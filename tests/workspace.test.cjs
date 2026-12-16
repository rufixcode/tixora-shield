const {test} = require("node:test");
const assert = require("node:assert/strict");
const {prepareWorkspace, workspace} = require("../backend/dist/workspace");
const {hashPassword, verifyPassword} = require("../backend/dist/password");
const empty = {targets:[], assessments:[], observations:[], findings:[], activity:[]};
const target = {id:"t", name:"Demo", url:"https://demo.invalid", owner:"QA", environment:"Test", authorization:"REF", scope:"In scope"};
const assessment = {id:"a", title:"Review", targetId:"t", targetName:"Demo", targetUrl:target.url, authorization:"REF", status:"Planned", notes:""};
const finding = {id:"f", assessmentId:"a", title:"Example", severity:"Low", verdict:"Confirmed", evidence:"Reviewed record", review:"Checked", remediation:"", impact:"High"};
const sample = {...empty, targets:[target], assessments:[assessment], findings:[finding]};
const prepare = (data, previous=empty) => prepareWorkspace(workspace.parse(data), previous, "qa@example.invalid").records;
test("password check accepts only matching passwords", () => {
  const hash = hashPassword("demo-password");
  assert.ok(verifyPassword("demo-password",hash));
  assert.ok(!verifyPassword("different",hash));
});
test("refuses expired approval", () => assert.throws(() => prepare({...sample,targets:[{...target,expiresOn:"2000-01-01"}]}), /in-scope/));
test("scope stays frozen and audit actor is server supplied", () => {
  const previous=prepare(sample);
  const next=prepare({...sample,targets:[{...target,name:"Revised"}]}, previous);
  assert.equal(next.assessments[0].scopeSnapshot.name,"Demo");
  assert.equal(next.activity[0].actor,"qa@example.invalid");
  assert.equal(next.findings[0].impact,"High");
});
test("requires a human note and real evidence", () => {
  for(const changes of [{review:" "},{evidence:"Review the original report for evidence."}])
    assert.throws(() => prepare({...sample,findings:[{...finding,...changes}]}),/Confirmation/);
});
test("verified fixes require retest evidence", () => {
  const fixed={...finding,resolution:"Verified fixed"};
  assert.throws(()=>prepare({...sample,findings:[fixed]}),/retest/);
  assert.equal(prepare({...sample,findings:[{...fixed,retest:"Checked"}]}).findings[0].resolution,"Verified fixed");
});
test("rejects orphan records", () => assert.throws(() => prepare({...sample, assessments:[]}),/reference/));
test("rejects silent removal", () => assert.throws(() => prepare(empty,prepare(sample)),/removed/));
