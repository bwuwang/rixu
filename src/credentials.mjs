import { execFileSync } from "node:child_process";
import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";
import {
  closeSync, constants, fstatSync, linkSync, mkdirSync, openSync, readFileSync, unlinkSync, writeFileSync,
} from "node:fs";
import { homedir } from "node:os";
import { dirname, isAbsolute, join } from "node:path";

const purpose = Buffer.from("日序 API connection v1", "utf8");
const keyBytes = 32;
const ivBytes = 12;
const tagBytes = 16;

function windowsProtect(bytes, operation) {
  const executable = join(process.env.SystemRoot || "C:\\Windows", "System32", "WindowsPowerShell", "v1.0", "powershell.exe");
  const command = [
    "$ErrorActionPreference = 'Stop'",
    "Add-Type -AssemblyName System.Security",
    "$data = [Convert]::FromBase64String([Console]::In.ReadToEnd())",
    `$purpose = [Convert]::FromBase64String('${purpose.toString("base64")}')`,
    `$result = [Security.Cryptography.ProtectedData]::${operation}($data, $purpose, [Security.Cryptography.DataProtectionScope]::CurrentUser)`,
    "[Console]::Write([Convert]::ToBase64String($result))",
  ].join("\n");
  const output = execFileSync(executable, ["-NoProfile", "-NonInteractive", "-Command", command], {
    input: bytes.toString("base64"), encoding: "utf8", stdio: ["pipe", "pipe", "pipe"],
    windowsHide: true, timeout: 10_000, maxBuffer: 16 * 1024,
  });
  if (!output.trim()) throw new Error("DPAPI returned no data");
  return Buffer.from(output.trim(), "base64");
}

function portableKeyPath() {
  const dataHome = process.env.XDG_DATA_HOME || "";
  const defaultHome = process.platform === "darwin" ? join(homedir(), "Library", "Application Support") : join(homedir(), ".local", "share");
  return join(isAbsolute(dataHome) ? dataHome : defaultHome, "rixu", "credentials.key");
}

function readPortableKey(path) {
  const fd = openSync(path, constants.O_RDONLY | constants.O_NOFOLLOW);
  try {
    const stat = fstatSync(fd);
    if (!stat.isFile() || stat.uid !== process.getuid() || (stat.mode & 0o077) !== 0 || stat.size !== keyBytes) {
      throw new Error("Invalid credential key file");
    }
    return readFileSync(fd);
  } finally {
    closeSync(fd);
  }
}

function portableKey(create) {
  const path = portableKeyPath();
  try {
    return readPortableKey(path);
  } catch (error) {
    if (!create || error.code !== "ENOENT") throw error;
  }
  mkdirSync(dirname(path), { recursive: true, mode: 0o700 });
  const temporary = `${path}.${randomBytes(12).toString("hex")}.tmp`;
  const fd = openSync(temporary, "wx", 0o600);
  try {
    try {
      writeFileSync(fd, randomBytes(keyBytes), { flush: true });
    } finally {
      closeSync(fd);
    }
    // Publish the complete key without replacing a key created by another process.
    try {
      linkSync(temporary, path);
    } catch (error) {
      if (error.code !== "EEXIST") throw error;
    }
  } finally {
    unlinkSync(temporary);
  }
  return readPortableKey(path);
}

function encrypt(bytes) {
  if (process.platform === "win32") return windowsProtect(bytes, "Protect");
  const iv = randomBytes(ivBytes);
  const cipher = createCipheriv("aes-256-gcm", portableKey(true), iv);
  cipher.setAAD(purpose);
  const encrypted = Buffer.concat([cipher.update(bytes), cipher.final()]);
  return Buffer.concat([iv, cipher.getAuthTag(), encrypted]);
}

function decrypt(bytes) {
  if (process.platform === "win32") return windowsProtect(bytes, "Unprotect");
  if (bytes.length <= ivBytes + tagBytes) throw new Error("Invalid credential ciphertext");
  const decipher = createDecipheriv("aes-256-gcm", portableKey(false), bytes.subarray(0, ivBytes));
  decipher.setAAD(purpose);
  decipher.setAuthTag(bytes.subarray(ivBytes, ivBytes + tagBytes));
  return Buffer.concat([decipher.update(bytes.subarray(ivBytes + tagBytes)), decipher.final()]);
}

export function createCredentialStore(store) {
  return {
    read() {
      const stored = store.readCredential();
      return stored ? JSON.parse(decrypt(Buffer.from(stored)).toString("utf8")) : null;
    },
    save(connection) {
      store.writeCredential(encrypt(Buffer.from(JSON.stringify(connection), "utf8")));
    },
    clear() { store.clearCredential(); },
  };
}
