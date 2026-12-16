import { BlockList, isIP } from "node:net";
import { lookup } from "node:dns";
import { request as https } from "node:https";
import { AppError } from "./domain.mjs";

const nonPublic = new BlockList();
for (const [network, bits] of [
  ["0.0.0.0",8], ["10.0.0.0",8], ["100.64.0.0",10], ["127.0.0.0",8],
  ["169.254.0.0",16], ["172.16.0.0",12], ["192.0.0.0",24], ["192.0.2.0",24],
  ["192.88.99.0",24], ["192.168.0.0",16], ["198.18.0.0",15], ["198.51.100.0",24],
  ["203.0.113.0",24], ["224.0.0.0",3],
]) nonPublic.addSubnet(network, bits);
for (const [network, bits] of [["2001::",23], ["2001:db8::",32], ["2002::",16], ["3fff::",20]]) {
  nonPublic.addSubnet(network, bits, "ipv6");
}

export function isPublicAddress(ip) {
  if (isIP(ip) === 4) return !nonPublic.check(ip);
  return isIP(ip) === 6 && /^[23]/.test(ip) && !ip.includes("%") && !nonPublic.check(ip, "ipv6");
}

const invalid = () => new AppError("请使用公网 HTTPS 地址，去掉账号、查询参数和片段。");
export function customBase(value) {
  const raw = typeof value === "string" ? value.trim() : "";
  if (!/^https:\/\//i.test(raw) || raw.length > 512 || /[^\x21-\x7e]|[\\?#@%]/.test(raw)) throw invalid();
  let url;
  try { url = new URL(raw); } catch { throw invalid(); }
  const host = url.hostname.replace(/^\[|\]$/g, "");
  if (url.port === "0" || (isIP(host) ? !isPublicAddress(host) :
    !host.includes(".") || /(^|\.)(localhost|local|internal|home|lan)$/.test(host) ||
    host.split(".").some(label => !/^[a-z0-9](?:[a-z0-9-]{0,61}[a-z0-9])?$/i.test(label)))) throw invalid();
  const path = url.pathname.replace(/\/+$/, "").replace(/\/(?:chat\/completions|models)$/, "");
  return url.origin + path.replace(/\/+$/, "");
}

// Resolve inside the HTTPS connection, so the checked addresses are the ones actually used.
export function publicLookup(host, options, callback) {
  lookup(host, { ...options, all:true }, (error, addresses) => {
    if (error) return callback(error);
    if (!addresses.length || !addresses.every(item => isPublicAddress(item.address))) return callback(invalid());
    if (options.all) callback(null, addresses);
    else callback(null, addresses[0].address, addresses[0].family);
  });
}

export function customRequest(url, { method, headers, signal, body }) {
  return new Promise((resolve, reject) => {
    const req = https(url, { method, headers, signal, agent:false, lookup:publicLookup }, res => {
      const chunks = [];
      let size = 0;
      res.on("error", reject);
      res.on("data", chunk => {
        size += chunk.length;
        if (size > 2 * 1024 * 1024) res.destroy(new AppError("服务商响应过大。", 502));
        else chunks.push(chunk);
      });
      res.on("end", () => resolve({
        status:res.statusCode, ok:res.statusCode >= 200 && res.statusCode < 300,
        json:() => JSON.parse(Buffer.concat(chunks).toString("utf8")),
      }));
    });
    req.on("error", reject);
    req.end(body);
  });
}
