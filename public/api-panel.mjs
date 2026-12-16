import {servicePresets, serviceAddress, balancePlan, parseBalanceConfig, readServiceImport} from "../src/model-services.mjs";

// A single editor for adding, testing and replacing the current model connection.
// Credentials never enter workspace state. After a successful request we use a short-lived ticket.
const previewCatalog = [
  { id:"openai", label:"OpenAI", base:"https://api.openai.com/v1" },
  { id:"deepseek", label:"DeepSeek", base:"https://api.deepseek.com" },
  { id:"custom", label:"自定义", base:"" },
];
const placeholders = { openai:"gpt-4o", deepseek:"deepseek-chat", custom:"输入服务商提供的模型 ID" };
const glyph = d => `<svg viewBox="0 0 24 24" width="1em" height="1em" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round" fill="none" aria-hidden="true"><path d="${d}"/></svg>`;
const plug = glyph("m7 7-5 5 5 5M17 7l5 5-5 5m-3-14-4 18");
const eye = glyph("M2 12Q12-3 22 12 12 27 2 12ZM9 12a3 3 0 1 1 6 0 3 3 0 1 1-6 0Z");
const hidden = glyph("M3 3l18 18M6.5 6.5Q4 8 2 12q6 9 14 6m-6-13q7-1 12 7l-2.8 3.5M9 10q-2 5 4 5");

export function createApiPanel({ui, h, icon, dialog, chooser, experience, request, assign, closeDialog, render, notify, syncPrivacy}) {
  const current = () => ui.models.selected;
  const available = () => ui.models.catalog.length > 0;
  const catalog = () => available() ? ui.models.catalog : previewCatalog;
  const presets = () => servicePresets.filter(item=>catalog().some(c=>c.id===item.id));

  function markup() {
    const editing = current().id !== "local" || !!ui.models.error;
    const removable = available() && editing;
    const name = current().id === "custom" ? new URL(current().base).host : current().label;
    return `<div class="dialog-heading api-heading">
      <div class="api-identity"><span class="api-symbol">${plug}</span>
        <div><h2 id="dialog-title">${editing ? "管理" : "添加"} API 连接</h2>
          <div class="api-status" role="status"></div>
        </div>
      </div>
      <button class="icon-button" type="button" data-action="close" aria-label="关闭">${icon("close")}</button>
    </div>
    <form class="api-panel" autocomplete="off" novalidate>
      <fieldset>
        <div class="api-caption api-service-title"><strong>服务商</strong>
          <button type="button" class="api-link" data-api="import" aria-expanded="false" ${available()?"":"disabled"}>${icon("add")}导入配置</button>
        </div>
        <div class="api-import" hidden>
          <p>粘贴单个连接的 JSON，核对服务地址后再测试。密钥和余额配置可选。</p>
          <textarea name="config" rows="3" spellcheck="false" autocomplete="off" autocapitalize="none" aria-label="JSON 连接配置"
            placeholder='{"baseUrl":"https://api.example.com/v1","model":"my-model","balance":{"path":"/balance","field":"data.balance","currency":"CNY"}}'></textarea>
          <p data-import-error role="alert" hidden></p>
          <div><button class="api-link" type="button" data-api="cancel-import">取消</button>
            <button class="api-link" type="button" data-api="apply-import">填入面板 ${icon("arrow")}</button></div>
        </div>
        <div class="field api-select"><select name="service" aria-label="选择服务商">
          ${catalog().some(c=>c.id==="custom") ? '<option value="">自定义地址</option>' : ""}
          ${presets().map(item=>`<option value="${h(item.base)}">${h(item.label)}</option>`).join("")}
        </select>
        </div>
        <div class="api-caption"><label for="api-base">API 地址</label><small data-base-kind></small></div>
        <div class="api-box">
          <input type="url" inputmode="url" id="api-base" name="base" placeholder="https://api.example.com/v1" autocapitalize="none" spellcheck="false" maxlength="512" aria-describedby="api-address-help">
          <button type="button" data-api="edit-url" aria-label="改为自定义地址">${icon("pencil")}</button>
        </div>
        <p id="api-address-help" hidden>公网 HTTPS 基础地址或 /chat/completions 端点</p>
        <div class="api-caption"><label for="api-key">API 密钥</label><small data-key-kind></small></div>
        <div class="api-box">
          <input type="password" id="api-key" name="key" autocomplete="new-password" spellcheck="false" autocapitalize="none" maxlength="512" ${available()?"":"disabled"}>
          <button type="button" data-api="eye" aria-label="显示密钥" aria-pressed="false" ${available()?"":"disabled"}>${eye}</button>
        </div>
        <div class="api-model-head">
          <strong id="api-model-label">对话模型</strong>
          <button type="button" class="api-link" data-api="refresh" ${available()?"":"disabled"}>${icon("retry")}<span>刷新列表</span></button>
        </div>
        <div class="api-model-row">
          <div class="api-box" data-manual>
            <input name="model" aria-label="模型 ID" autocomplete="off" spellcheck="false" autocapitalize="none" maxlength="150">
          </div>
          <div class="field" data-listed hidden><select aria-label="选择模型" name="listed"></select></div>
          <button type="button" class="api-mode" data-api="mode" hidden></button>
        </div>
        <details class="api-billing">
          <summary>${icon("meter")}<strong>余额监测</strong><small data-bill-label></small>${icon("down")}</summary>
          <div class="field api-select"><select name="billingMode" aria-label="余额监测方式">
            <option value="auto">自动识别</option><option value="field">自定义接口</option><option value="off">关闭监测</option>
          </select></div>
          <p data-bill-hint></p>
          <div data-bill-fields hidden>
            <label class="api-caption" for="bill-path">余额地址</label>
            <div class="api-box"><input name="billPath" id="bill-path" placeholder="/user/balance" inputmode="url" spellcheck="false" autocapitalize="none" maxlength="700"></div>
            <div class="api-bill-grid">
              <div><label class="api-caption" for="bill-field">金额字段</label>
                <div class="api-box"><input name="billField" id="bill-field" placeholder="data.balance" spellcheck="false" autocapitalize="none" maxlength="120"></div></div>
              <div><div class="api-caption">单位</div><div class="field api-select"><select name="billUnit" aria-label="余额单位">
                <option value="CNY">人民币</option><option value="USD">美元</option><option value="EUR">欧元</option><option value="CREDITS">点数</option>
              </select></div></div>
            </div>
          </div>
        </details>
        <div class="api-info" role="status"></div>
        <div class="form-error" role="alert" hidden></div>
        <footer class="dialog-footer">
          <button class="button button-soft" type="button" data-api="test" ${available()?"":"disabled"}>${icon("pulse")}<span>测试连接</span></button>
          <button class="button button-primary" type="submit" disabled>保存并启用</button>
        </footer>
        ${removable ? `<div class="api-remove">
          <button type="button" class="api-link" data-api="remove">${icon("chatTrash")}移除当前连接</button>
          <div data-removal hidden><p>${ui.models.error ? "清除本机无法解锁的连接记录？" : `移除 ${h(name)} 的密钥？联网对话需要重新连接模型。`}</p>
            <button type="button" class="button button-soft" data-api="cancel">取消</button>
            <button type="button" class="button danger" data-api="disconnect">确认移除</button>
          </div></div>` : ""}
      </fieldset>
    </form>`;
  }

  function mount() {
    const form = dialog.querySelector(".api-panel");
    const find = sel => form.querySelector(sel);
    const button = id => find(`[data-api="${id}"]`);
    const { base, key, model, listed, service, config, billingMode, billPath, billField, billUnit } = form.elements;
    const status = dialog.querySelector(".api-status");
    const info = find(".api-info"), error = find(".form-error"), save = find("[type=submit]");
    const live = available(), initial = current(), initialId=ui.models.connectionId;
    const active = () => dialog.open && dialog.contains(form);
    const candidates = catalog();
    let provider, ticket = "", verified = "", saved = false, busy = false;

    function state(text, kind="idle") {
      status.textContent = text;
      status.dataset.state = kind;
    }
    function message(text, good=false) {
      info.textContent = text;
      info.classList.toggle("good",good);
    }
    function resetTest() {
      error.hidden = true;
      verified = "";
      save.disabled = true;
      save.textContent = "保存并启用";
      state(live ? "待测试" : "离线预览");
      message(live ? "测试会发送一条简短消息，服务商可能收费。" :
        "当前为离线预览。请在安卓应用或桌面服务版中连接模型。");
    }
    function mask(visible=false) {
      key.type = visible ? "text" : "password";
      syncPrivacy?.();
      button("eye").innerHTML = visible ? hidden : eye;
      button("eye").setAttribute("aria-pressed",String(visible));
      button("eye").setAttribute("aria-label",visible?"隐藏密钥":"显示密钥");
    }
    function keyHint() {
      key.placeholder = !live ? "预览时无需输入密钥" : ticket || saved ? "••••••••••••" : "粘贴 API 密钥";
      find("[data-key-kind]").textContent = ticket ? "已提交 · 可重新填写" : saved ? "已保存 · 留空沿用" : "本机加密保存";
      button("eye").hidden = !!ticket || saved;
    }
    function mode(manual) {
      find("[data-manual]").hidden = !manual;
      find("[data-listed]").hidden = manual;
      button("mode").hidden = !listed.options.length;
      button("mode").innerHTML = manual ? icon("layers") + "列表" : icon("add") + "手填";
      if (!manual) model.value = listed.value;
    }
    function resetKey(clear=true) {
      ticket = "";
      saved = false;
      if (clear) { key.value = ""; mask(); }
      keyHint();
      listed.replaceChildren();
      mode(true);
      resetTest();
    }
    const matchPreset = value => presets().find(item=>item.base===serviceAddress(value));
    function billingHint() {
      const mode = billingMode.value;
      const plan = balancePlan({id:"custom",base:serviceAddress(base.value)});
      find("[data-bill-fields]").hidden = mode!=="field";
      find("[data-bill-label]").textContent = mode==="off" ? "已关闭" : mode==="field" ? "自定义" :
        !plan ? "待配置" : plan.kind==="key" ? "自动 · 密钥额度" : "自动 · 账户余额";
      find("[data-bill-hint]").textContent = mode==="off" ? "停用此连接的余额查询。" : mode==="field" ?
        "使用同一域名和端口的 GET 接口，沿用 API 密钥。请填写返回的金额字段，如 data.balance。" :
        plan ? "连接启用后查询 "+plan.path+"，仅在查看助手或设置时自动更新。" :
        "未识别到余额接口。服务商如有提供，可选择自定义接口。";
    }
    function fillBilling(value) {
      billingMode.value=value?.kind || "auto";
      billPath.value=value?.path || "";
      billField.value=value?.field || "";
      billUnit.value=value?.currency || "CNY";
      chooser.sync(billingMode);
      chooser.sync(billUnit);
      billingHint();
    }
    function readBilling() {
      try {
        return parseBalanceConfig(billingMode.value==="field" ?
          {path:billPath.value,field:billField.value,currency:billUnit.value} : billingMode.value, serviceAddress(base.value));
      } catch(e) {
        find(".api-billing").open=true;
        throw e;
      }
    }
    const billingOnly = () => !!(saved && !ticket && !key.value && initialId &&
      initial.model===model.value.trim() && initial.id===provider);
    function changedBilling() {
      if (!billingOnly()) return;
      error.hidden=true;
      save.disabled=false;
      save.textContent="保存余额设置";
      message("只更新余额设置，保留当前连接，无需测试模型。");
    }
    function showImport(open) {
      find(".api-import").hidden=!open;
      syncPrivacy?.();
      button("import").setAttribute("aria-expanded",String(open));
      find("[data-import-error]").hidden=true;
      config.value="";
      if (open) config.focus();
    }
    function applyImport() {
      try {
        const item=readServiceImport(config.value);
        choose(matchPreset(item.base) || candidates.find(c=>c.id==="custom"),item.base);
        model.value=item.model;
        key.value=item.key;
        fillBilling(item.balance);
        find(".api-billing").open=item.balance?.kind==="field";
        showImport(false);
        state("已填入 · 待核对");
        message("请核对地址和模型后测试。测试可能收费。");
        experience.effects.animate(find(".api-select"),{opacity:[.4,1]},260);
      } catch(e) {
        const warning=find("[data-import-error]");
        warning.textContent=e.message;
        warning.hidden=false;
      }
    }
    function choose(item, prefill="", first=false, editing=false) {
      provider = item.id;
      resetKey();
      saved = first && initial.id === provider;
      base.value = (saved && provider==="custom" ? initial.base : prefill || item.base) || "";
      const preset = editing ? null : matchPreset(base.value);
      const custom = !preset;
      service.value=preset?.base || "";
      chooser.sync(service);
      base.readOnly = !!preset;
      button("edit-url").hidden = custom || !candidates.some(c=>c.id==="custom");
      find("[data-base-kind]").textContent = custom ? "兼容 OpenAI" : "预设地址";
      find("#api-address-help").hidden = !custom;
      model.placeholder = placeholders[provider] || placeholders.custom;
      model.value = saved ? initial.model : "";
      fillBilling(saved ? initial.balance : null);
      keyHint();
      if (saved) state("使用中", "ok");
      else if (live) state("未配置");
      if (!first) {
        experience.effects.animate(base,{ opacity:[.35,1],transform:["translateY(3px)","none"] },200);
        if (custom && (editing || !base.value)) base.focus();
      }
    }
    function connection() {
      const details = { provider, base:base.value.trim() };
      if (!details.base) { base.focus(); throw Error("请填写 API 地址。"); }
      if (key.value.trim()) return { ...details, key:key.value.trim() };
      if (ticket) return { ...details, token:ticket };
      if (saved) return { ...details, useSaved:true };
      key.focus();
      throw Error("请先填写 API 密钥。");
    }
    function pending(op) {
      busy = !!op;
      find("fieldset").disabled = busy;
      form.setAttribute("aria-busy", String(busy));
      form.dataset.pending = op;
      button("refresh").lastElementChild.textContent = op==="refresh"?"刷新中":"刷新列表";
      button("test").lastElementChild.textContent = op==="test"?"测试中":"测试连接";
      save.textContent = op==="save"?"保存中":billingOnly()&&!save.disabled?"保存余额设置":"保存并启用";
    }

    async function perform(op) {
      if (!live || busy || !active()) return;
      const commit = op==="save" || op==="disconnect";
      error.hidden = true;
      try {
        if (!find(".api-import").hidden && op!=="disconnect") {
          const warning=find("[data-import-error]");
          warning.textContent="请先将配置填入面板，或取消导入。";
          warning.hidden=false;
          warning.scrollIntoView({block:"nearest"});
          return;
        }
        const balance = op==="save" || op==="test" ? readBilling() : null;
        if (commit) {
          const onlyBalance = op==="save" && billingOnly();
          if (op==="save" && !onlyBalance && (!verified || verified!==model.value.trim() || !ticket)) return;
          pending(op);
          ui.busy = true;
          const result = onlyBalance ? await request("/api/model/balance-config",{connectionId:initialId,balance}) :
            op==="save" ? await request("/api/model/activate",{token:ticket,model:verified,balance}) :
            await request("/api/model/disconnect",{});
          assign(result);
          if (active()) closeDialog();
          render();
          experience.haptic("confirm");
          notify(onlyBalance ? "余额设置已更新。" : op==="save" ? "模型已启用，密钥已在本机加密保存。" : "已移除连接。联网对话需重新启用模型。");
          return;
        }
        resetTest();
        const details = connection();
        if (op==="test" && !model.value.trim()) { model.focus(); throw Error("请填写模型 ID，或刷新列表后选择。"); }
        const start = performance.now();
        pending(op);
        state(op==="test" ? "测试中" : "获取模型中","busy");
        if (details.key) { key.value=""; mask(); }
        const result = op==="refresh" ? await request("/api/model/discover",details) :
          await request("/api/model/test",{ ...details,model:model.value.trim() });
        if (!active()) return;
        ticket = result.token;
        saved = false;
        keyHint();
        if (op==="refresh") {
          listed.replaceChildren(...result.models.map(id=>new Option(id,id)));
          if (result.models.includes(model.value.trim())) listed.value = model.value.trim();
          const keepManual = !result.models.length || !!model.value.trim() && !result.models.includes(model.value.trim());
          mode(keepManual);
          chooser.sync(listed);
          state(result.models.length ? `已获取 ${result.models.length} 个模型` : "手填模型");
          message(!result.models.length ? "此服务未提供模型列表，请手填模型 ID 后测试。测试可能收费。" :
            keepManual ? "已保留手填的模型 ID，可切回列表选择。测试可能收费。" : "可以从列表选择或手填模型 ID。测试可能收费。");
          experience.effects.animate(find(".api-model-row"),{opacity:[.35,1],transform:["translateY(5px)","none"]},220);
        } else {
          verified = result.model;
          state("测试通过","ok");
          message(`响应 ${Math.round(performance.now()-start)} ms · 启用后，普通对话将发给此服务商。`,true);
          save.disabled = false;
          experience.haptic("confirm");
          experience.effects.animate(save,{transform:["scale(.97)","none"]},230);
        }
      } catch (e) {
        if (!active()) return;
        if (e.status===409 || /过期|已变化/.test(e.message)) resetKey();
        state(commit ? "操作未完成" : op==="test" ? "未通过测试" : "未获取模型","error");
        error.textContent = e.message;
        error.hidden = false;
        if (op==="refresh") message("无法获取列表时，也可以手填模型 ID 测试。");
        experience.effects.animate(error,{ transform:["translateX(-4px)","translateX(3px)","none"] },210);
        error.scrollIntoView({block:"nearest"});
      } finally {
        if (commit) ui.busy = false;
        pending("");
      }
    }

    choose(candidates.find(c=>c.id===initial.id)||candidates[0], "", true);
    service.addEventListener("change",()=>choose(matchPreset(service.value) || candidates.find(c=>c.id==="custom")));
    billingMode.addEventListener("change",billingHint);
    for (const field of [billingMode,billPath,billField,billUnit]) field.addEventListener("input",changedBilling);
    base.addEventListener("input",()=>{
      resetKey();
      model.value="";
      const match=matchPreset(base.value);
      service.value=match?.base || "";
      chooser.sync(service);
      fillBilling(null);
    });
    key.addEventListener("input",()=>resetKey(false));
    model.addEventListener("input",resetTest);
    listed.addEventListener("change",()=>{model.value=listed.value;resetTest();});
    form.addEventListener("submit",e=>{e.preventDefault();void perform("save");});
    form.addEventListener("click",e=>{
      const node=e.target.closest("[data-api]");
      if (!node || busy || node.disabled) return;
      const op=node.dataset.api;
      if (op==="import") showImport(find(".api-import").hidden);
      else if (op==="cancel-import") showImport(false);
      else if (op==="apply-import") applyImport();
      else if (op==="edit-url") choose(candidates.find(c=>c.id==="custom"),base.value,false,true);
      else if (op==="eye") mask(key.type==="password");
      else if (op==="mode") {
        const manual = find("[data-manual]").hidden;
        if (!manual && [...listed.options].some(o=>o.value===model.value)) listed.value=model.value;
        mode(manual);
        chooser.sync(listed);
        resetTest();
        if (manual) {model.focus();model.select();}
        else listed.nextElementSibling.click();
      } else if (op==="remove" || op==="cancel") {
        find("[data-removal]").hidden = op!=="remove";
        button("remove").hidden = op==="remove";
        find(".api-remove").scrollIntoView({block:"nearest"});
      } else void perform(op);
    });
  }
  return {markup,mount};
}
