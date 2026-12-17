import type {Finding} from "./reviewData";
const guidance: Record<string,[string,string,string]>={
  "CWE-548":["Directory listing","A listing could disclose file names or sensitive records.","Disable directory indexing and keep nonpublic files outside public directories."],
  "CWE-552":["Exposed files","Private files may be visible to unintended readers.","Keep private files outside the web root and require authorization for file access."],
  "CWE-89":["SQL injection","If input changes the structure of a database query, private records could be read or modified without permission.","Use parameterized queries, keep user data separate from SQL, and restrict database privileges."],
  "CWE-79":["Cross-site scripting","Unsafe rendering could let untrusted content run in another visitor’s browser.","Use context-aware output encoding, safe rendering APIs and vetted HTML sanitization where rich text is necessary."],
  "CWE-200":["Information disclosure","Sensitive data could become visible to people who should not see it.","Limit response fields to authorized data and keep diagnostic details in protected logs."],
  "CWE-209":["Detailed error messages","Error details could reveal private application or infrastructure information.","Return a generic error with a reference ID and restrict access to diagnostic logs."],
  "CWE-862":["Missing authorization","A missing permission check could expose restricted records or actions.","Enforce permissions on the server for each operation and deny access by default."],
  "CWE-352":["Cross-site request forgery","An unwanted action could occur in a signed-in user’s session.","Use framework CSRF protections and appropriate SameSite cookie settings."],
  "CWE-614":["Cookie transport","A sensitive cookie could travel over an unencrypted connection.","Use HTTPS throughout and mark sensitive cookies Secure."],
  "CWE-22":["Path traversal","File access could extend beyond the intended storage area.","Use fixed file identifiers, enforce directory boundaries and minimize filesystem permissions."],
  "CWE-287":["Improper authentication","An application may accept an identity without enough proof.","Use a maintained authentication framework and enforce identity checks on the server."],
};

export function guidanceFor(item:Finding){
  const key=item.category?.trim().toUpperCase() || "";
  if(Object.hasOwn(guidance,key))return guidance[key];
  if(/\bsql injection\b/i.test(item.title))return guidance["CWE-89"];
  if(/cross.site scripting/i.test(item.title))return guidance["CWE-79"];
}

