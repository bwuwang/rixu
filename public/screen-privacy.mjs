// Mandatory protection always takes priority over the user's optional page list.
export function blockScreenshots({settings={},page,sheet="",proposalType,ledgerContent=false,credential=false}) {
  if (!page || page==="ledger" || sheet==="cash" || sheet==="ledgerAi" ||
      proposalType==="ledger" || ledgerContent || credential) return true;
  const mode=settings.captureMode??"standard";
  if (mode==="standard")return false;
  if (mode!=="custom")return true;
  const extra=settings.protectedPages;
  if (!Array.isArray(extra))return true;
  const group=sheet.startsWith("note")?"notes":sheet.startsWith("habit")?"habits":
    sheet.startsWith("goal")?"goals":sheet.startsWith("task")?"tasks":
    ["documents","viewer","assistantPanel","history","threadDelete","proposal","role","roleNew","memory","memoryEdit"].includes(sheet)?"assistant":"";
  return extra.includes(page) || (!!group && extra.includes(group));
}

export function createScreenPrivacy({ui,app,dialog,host,root}) {
  let token=0, last;
  const send=blocked=>{
    const next=++token;
    if (blocked) root.setAttribute("data-screen-pending","");
    else root.removeAttribute("data-screen-pending");
    last=blocked;
    host.rixuNative.postMessage(JSON.stringify({type:"screenPrivacy",blocked,token:next}));
  };
  host.rixuPrivacyReady=id=>{
    if(id===token && last===true)root.removeAttribute("data-screen-pending");
  };
  const sync=(force=false)=>{
    if(!ui.state || !app.dataset.page)return;
    const sheet=dialog.open?ui.dialog:"";
    const page=app.dataset.page;
    const credential=!!sheet && !!dialog.querySelector('.api-import:not([hidden]),input[name="key"]:not([type="password"]),input[type="password"]:not([name="key"])');
    const ledgerContent=(sheet==="viewer" && !!ui.dialogData?.sensitive) ||
      (page==="assistant" && (ui.toolId?.startsWith("ledger.") ||
      !!app.querySelector("[data-private-ledger]"))) ||
      (sheet==="history" && ui.state.messages.some(m=>m.trace?.some(t=>t.id?.startsWith("ledger."))));
    const blocked=blockScreenshots({settings:ui.state.settings,page,sheet,ledgerContent,credential,
      proposalType:sheet==="proposal"?ui.dialogData?.proposal?.type:undefined});
    if(force || last!==blocked)send(blocked);
  };
  host.rixuSyncPrivacy=()=>sync(true);
  return {sync};
}
