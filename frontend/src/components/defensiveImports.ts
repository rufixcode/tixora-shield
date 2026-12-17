import { severities, type Finding, type Observation } from "./reviewData";

const maxEntries = 250;
const label = (value: unknown, length: number) => typeof value === "string" ? value.trim().slice(0, length) : "";

export function importNmap(content: string, assessmentId: string): Observation[] {
  if (/<!ENTITY|<!DOCTYPE\s+[^>]*\[/i.test(content)) throw new Error("Nmap XML must not contain entity definitions.");
  const xml = new DOMParser().parseFromString(content, "application/xml");
  if (xml.querySelector("parsererror") || xml.documentElement.localName !== "nmaprun" ||
      xml.doctype?.systemId) {
    throw new Error("Choose a valid Nmap XML export.");
  }
  const observations: Observation[] = [];
  for (const host of xml.querySelectorAll("nmaprun > host")) {
    const asset = label(host.querySelector("address")?.getAttribute("addr"), 250);
    if (!asset) continue;
    for (const port of host.querySelectorAll("ports > port")) {
      if (port.querySelector("state")?.getAttribute("state") !== "open") continue;
      const number = port.getAttribute("portid") ?? "";
      if (!/^\d{1,5}$/.test(number) || Number(number) < 1 || Number(number) > 65535) continue;
      const protocol = label(port.getAttribute("protocol"), 30);
      const service = label(port.querySelector("service")?.getAttribute("name"), 150);
      observations.push({ id: crypto.randomUUID(), assessmentId, asset, port: number, protocol, service, source: "Nmap XML", notes: "" });
      if (observations.length > maxEntries) throw new Error("Import up to 250 open services per file.");
    }
  }
  if (!observations.length) throw new Error("The file contains no open services to import.");
  return observations;
}

export function importZap(content: string, assessmentId: string): Finding[] {
  const json = JSON.parse(content);
  if (!Array.isArray(json?.site)) throw new Error("Choose a ZAP JSON report containing sites.");
  const findings: Finding[] = [];
  for (const [siteIndex,site] of json.site.entries()) {
    if (!Array.isArray(site?.alerts)) continue;
    for (const [alertIndex,alert] of site.alerts.entries()) {
      const title = label(alert?.alert ?? alert?.name, 150);
      if (!title) continue;
      const risk = Number(alert.riskcode);
      const severity = Number.isInteger(risk) && risk >= 0 && risk <= 3 ? severities[4 - risk] : "Informational";
      const id = label(alert.pluginid, 20);
      const cwe = label(alert.cweid, 10);
      const source=id && /^\d+$/.test(id)?"Imported ZAP alert "+id:"Imported ZAP alert";
      const index=Array.isArray(alert.instances)?alert.instances.findIndex((instance:{evidence?:unknown})=>label(instance?.evidence,1)!==""):-1;
      const evidence=index<0?source+". Review the original report for evidence.":
        source+". Evidence reference in original JSON: site["+siteIndex+"].alerts["+alertIndex+"].instances["+index+"].evidence. Check the original before confirming.";
      findings.push({
        id: crypto.randomUUID(), assessmentId, title, severity, evidence,
        verdict: "Pending review", review: "", remediation: "",
        category: /^\d+$/.test(cwe) && Number(cwe) > 0 ? `CWE-${cwe}` : "",
      });
      if (findings.length > maxEntries) throw new Error("Import up to 250 alert groups per file.");
    }
  }
  if (!findings.length) throw new Error("The file contains no ZAP alerts to import.");
  return findings;
}
