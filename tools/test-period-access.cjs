// Exercise the actual GAS handlers with synthetic identities; no live users.
const fs = require('node:fs'), Module = require('node:module'), path = require('node:path');
const { buildSync } = require('esbuild');
const schoolTime = new Module(path.resolve('tools/.school-time-fixture.cjs'));
schoolTime.filename = path.resolve('tools/.school-time-fixture.cjs'); schoolTime.paths = module.paths;
schoolTime._compile(buildSync({ entryPoints: ['src/portal/schoolTime.ts'], bundle: true, platform: 'node', format: 'cjs', write: false }).outputFiles[0].text, schoolTime.filename);
const fixture = fs.readFileSync('tools/test-gas-economy.cjs', 'utf8').split("call('setup');")[0];
const probe = String.raw`
call('setup');
const settings = sheets.get('Settings');
for (const [key,value] of Object.entries({schoolDomain:'period.example',adminEmails:'teacher@period.example'})) settings.rows.find(row=>row[0]===key)[1]=value;
const headers = vm.runInContext('GC_HEADERS.Users',context);
for (const [email,role] of [['teacher@period.example','admin'],['a@period.example','student'],['b@period.example','student']]) sheets.get('Users').appendRow(headers.map(key=>({email,role,name:email[0],class:'2-1',number:email[0]==='a'?'1':'2'})[key]??''));
const admin = call('gcSignSession_','teacher@period.example','admin',call('gcSettings_'));
const a = call('gcSignSession_','a@period.example','student',call('gcSettings_'));
const b = call('gcSignSession_','b@period.example','student',call('gcSettings_'));
const now = Date.now;
const at = (time,date='2026-12-03')=>Date.parse(date+'T'+time+'+09:00');
const record=(token,payload={})=>call('gcDispatch_',{action:'recordPeriodAccess',session:token,payload}).periodAccess;
const period=()=>call('gcAdminDashboard_',admin).periodAccess.find(p=>p.label==='1時間目');
try {
 Date.now=()=>at('08:40:00');
 context.gcToday_=()=>new Date(Date.now()+9*3600000).toISOString().slice(0,10);
 // Old deployments have no new sheet: create only the log, preserve all others.
 sheets.delete('PeriodAccess');
 const userRows=JSON.stringify(sheets.get('Users').rows);
 assert.equal(record(admin),null);
 assert.equal(sheets.has('PeriodAccess'),false,'admins create no tracking data');
 assert.throws(()=>record('guest:local'),e=>e.code==='LOGIN_REQUIRED');
 assert.throws(()=>record(null),e=>e.code==='LOGIN_REQUIRED');
 const first=record(a,{email:'b@period.example',firstAccessAt:'2020-01-01T00:00:00Z'});
 assert.equal(first.key,'2026-12-03:08:40');
 assert.equal(first.firstAccessAt,'2026-12-02T23:40:00.000Z','server time wins over submitted fields');
 assert.equal(sheets.get('PeriodAccess').rows[1][1],'a@period.example','session decides the student');
 assert.equal(JSON.stringify(sheets.get('Users').rows),userRows,'tracking does not modify balances, daily login or personal limits');
 const beforeLock=lockCalls;
 for(let i=0;i<30;i++) record(a);
 assert.equal(lockCalls,beforeLock,'warm repeats take no lock and no write');
 cache.clear();
 Date.now=()=>at('08:41:00'); record(a);
 assert.equal(sheets.get('PeriodAccess').rows.length,2,'durable duplicate check survives eviction');
 Date.now=()=>at('08:45:00'); record(b);
 assert.equal(period().users.length,2);
 assert.equal(period().users[0].name,'a');
 assert.equal(period().users[0].firstAccessAt,first.firstAccessAt,'repeat visits preserve the first timestamp');
 assert.throws(()=>call('gcAdminDashboard_',a),e=>e.code==='FORBIDDEN');
 Date.now=()=>at('09:30:00'); assert.equal(record(a),null,'end of lesson excluded');
 Date.now=()=>at('09:39:59'); assert.equal(record(a),null,'break excluded');
 Date.now=()=>at('09:40:00'); assert.ok(record(a));
 assert.equal(call('gcAdminDashboard_',admin).periodAccess.find(p=>p.label==='2時間目').users.length,1);
 assert.equal(call('gcSchoolPeriods_','2026-12-07').find(p=>p.label==='5時間目').start,'13:35');
 assert.equal(call('gcSchoolPeriods_','2026-12-07').some(p=>p.label==='6時間目'),false);
 Date.now=()=>at('08:45:00','2026-12-05'); assert.equal(record(a),null,'weekend excluded');
 // The normal school-hours prohibition must not suppress observation of permitted learning.
 Date.now=()=>at('10:45:00'); properties.set('GC_SCHOOL_ACCESS_ENABLED','1'); record(a);
 assert.equal(call('gcAdminDashboard_',admin).periodAccess.find(p=>p.label==='3時間目').users.length,1);
 properties.set('GC_SCHOOL_ACCESS_ENABLED','0');
 // An expired ten-minute cap does not get started/renewed by this endpoint.
 settings.appendRow(['playLimitedEmails',JSON.stringify(['a@period.example']),'']);
 settings.appendRow(['playLimitToday',JSON.stringify({dateKey:'2026-12-03',expiresByEmail:{'a@period.example':'2026-12-03T00:00:00Z'}}),'']);
 Date.now=()=>at('11:45:00'); assert.ok(record(a));
 assert.throws(()=>call('gcSession_',a,false),e=>e.code==='PLAY_TIME_EXPIRED','other actions still enforce the cap');
 settings.rows.find(row=>row[0]==='playLimitedEmails')[1]='[]';
 // Lock contention must not interrupt login/play; a subsequent attempt can succeed.
 cache.clear(); const originalLock=context.LockService.getScriptLock;
 context.LockService.getScriptLock=()=>({tryLock:()=>false,releaseLock:()=>{throw Error('not acquired');}});
 Date.now=()=>at('13:50:00'); assert.equal(record(b),null);
 context.LockService.getScriptLock=originalLock; assert.ok(record(b));
 // Different days remain separate, yesterday is available, and old history isn't read.
 Date.now=()=>at('08:50:00','2026-12-04'); record(a);
 const yesterday=call('gcAdminDashboard_',admin).yesterday.periodAccess.find(p=>p.label==='1時間目');
 assert.equal(yesterday.users.length,2);
 assert.equal(period().users.length,1);
 const writesBefore=sheets.get('PeriodAccess').getLastRow();
 for(let i=0;i<30;i++) {
   const email='class'+i+'@period.example';
   sheets.get('Users').appendRow(headers.map(key=>({email,role:'student',name:'Synthetic '+i,class:'2-2',number:i+1})[key]??''));
   const token=call('gcSignSession_',email,'student',call('gcSettings_'));
   record(token);record(token);
 }
 assert.equal(sheets.get('PeriodAccess').getLastRow()-writesBefore,30,'30 students produce exactly 30 writes, not 60');
 assert.equal(period().users.length,31);
 const index=JSON.parse(properties.get('GC_PERIOD_ACCESS_INDEX'));
 const history=Array.from({length:1000},()=>['2026-11-01','old@period.example','2026-11-01:08:40','2026-11-01T00:00:00Z']);
 sheets.get('PeriodAccess').rows.splice(1,0,...history);
 index.days.forEach(day=>day.start+=history.length);
 index.days.unshift({date:'2026-11-01',start:2});
 properties.set('GC_PERIOD_ACCESS_INDEX',JSON.stringify(index));
 let accessRowsRead=0; const getRange=Sheet.prototype.getRange;
 Sheet.prototype.getRange=function(row,column,height=1,width=1){if(this.name==='PeriodAccess')accessRowsRead+=height;return getRange.call(this,row,column,height,width);};
 // An index may contain later days; each date must stop at the next boundary.
 call('gcAdminDashboard_',admin);
 assert.ok(accessRowsRead<50,'dashboard reads only the two requested dates, excluding 1000 historical records');
 assert.ok(properties.get('GC_PERIOD_ACCESS_INDEX').length<3000);
 console.log('Period access: authenticated first visits, deduplication, time boundaries, privacy, fail-safe retries and day ranges passed');
} finally { Date.now=now; }
`;
const runner = new Module(path.resolve('tools/.period-access-fixture.cjs'));
runner.filename=path.resolve('tools/.period-access-fixture.cjs');runner.paths=module.paths;
runner._compile(fixture+probe,runner.filename);
// Compare all timetable minutes, including Monday/other weekdays/weekends.
const vm = require('node:vm');
const context=vm.createContext({Date});vm.runInContext(fs.readFileSync('gas/Code.gs','utf8'),context);
for(const date of ['2026-12-03','2026-12-05','2026-12-06','2026-12-07']) {
 const periods=context.gcSchoolPeriods_(date);
 for(let minute=0;minute<1440;minute++) {
  const clock=String(Math.floor(minute/60)).padStart(2,'0')+':'+String(minute%60).padStart(2,'0');
  const expected=periods.find(p=>clock>=p.start&&clock<p.end);
  require('node:assert/strict').equal(schoolTime.exports.schoolPeriodAt(Date.parse(date+'T'+clock+':00+09:00'))?.key,expected?.key);
 }
}
console.log('Frontend/GAS timetable parity passed (5,760 minute boundaries)');
