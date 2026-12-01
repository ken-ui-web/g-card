// Real GAS aggregation, synthetic historical records, no production requests.
const fs = require('node:fs'), Module = require('node:module'), path = require('node:path');
const fixture = fs.readFileSync('tools/test-gas-economy.cjs', 'utf8').split("call('setup');")[0];
const probe = String.raw`
call('setup');
const settings = sheets.get('Settings');
settings.rows.find(row => row[0] === 'schoolDomain')[1] = 'dashboard.example';
settings.rows.find(row => row[0] === 'adminEmails')[1] = 'teacher@dashboard.example';
context.gcToday_ = () => '2026-12-01';
const headers = vm.runInContext('GC_HEADERS.Users', context);
for (const data of [{email:'teacher@dashboard.example',role:'admin',name:'Teacher'}, {email:'a@dashboard.example',role:'student',name:'A',lastLoginDate:new Date('2026-12-01T00:00:00Z')}, {email:'b@dashboard.example',role:'student',name:'B',lastLoginDate:'2026-11-30'}]) {
  sheets.get('Users').appendRow(headers.map(key => data[key] ?? ''));
}
const token = call('gcSignSession_', 'teacher@dashboard.example', 'admin', call('gcSettings_'));
for (let i=0; i<1000; i++) {
  sheets.get('TestResponses').appendRow(['t'+i,'test','a@dashboard.example',1,'x'.repeat(20000),0,0,0,0,0,'done','2026-10-01T01:00:00Z']);
  sheets.get('ReflectionResponses').appendRow(['r'+i,'lesson','a@dashboard.example','x'.repeat(20000),0,'2026-10-01T01:00:00Z']);
  sheets.get('PointLog').appendRow(['p'+i,'a@dashboard.example',10,'login_bonus',new Date('2026-10-01T00:00:00Z'),0,'2026-10-01T01:00:00Z']);
}
const today = '2026-11-30T15:30:00Z', yesterday = '2026-11-30T14:59:00Z';
for (const [id, at] of [['now',today],['prior',yesterday],['',today]]) {
  const row=Array(12).fill('');row[0]=id;row[11]=at;sheets.get('TestResponses').appendRow(row);
}
sheets.get('ReflectionResponses').appendRow(['reflection','lesson','a@dashboard.example','',0,today]);
sheets.get('PointLog').appendRow(['plus','a@dashboard.example',25,'test','ref',0,today]);
sheets.get('PointLog').appendRow(['minus','a@dashboard.example',-9,'buy_card','ref',0,today]);
sheets.get('PointLog').appendRow(['login','a@dashboard.example',10,'login_bonus',new Date('2026-11-29T15:00:00Z'),0,yesterday]);
let bytes=0, formats=0;
const range=Sheet.prototype.getRange;
Sheet.prototype.getRange=function(...args) {
 const result=range.apply(this,args),read=result.getValues;
 result.getValues=()=>{const rows=read();bytes+=JSON.stringify(rows).length;return rows;};return result;
};
const format=context.Utilities.formatDate;
context.Utilities.formatDate=(...args)=>{formats++;return format(...args);};
const result=call('gcAdminDashboard_',token);
console.log(JSON.stringify({historicalRowsPerTable:1000,readBytes:bytes,dateServiceCalls:formats,todayTests:result.testAttempts,yesterdayTests:result.yesterday.testAttempts}));
assert.equal(result.testAttempts,1);assert.equal(result.yesterday.testAttempts,1);
assert.equal(result.reflectionSubmissions,1);assert.equal(result.pointsIssued,25);assert.equal(result.pointsSpent,9);
assert.equal(result.yesterday.pointsIssued,10);assert.equal(result.logins,1);assert.equal(result.yesterday.logins,2);
assert.ok(bytes < 200000,'dashboard must not load historical answer/reflection payloads');
assert.ok(formats < 20,'dashboard must not call the date service for every historical row');
const studentToken=call('gcSignSession_','a@dashboard.example','student',call('gcSettings_'));
assert.throws(()=>call('gcAdminDashboard_',studentToken),error=>error.code==='FORBIDDEN');
`;
const runner = new Module(path.resolve('tools/.dashboard-fixture.cjs'));
runner.filename = path.resolve('tools/.dashboard-fixture.cjs'); runner.paths=module.paths;
runner._compile(fixture + probe, runner.filename);
