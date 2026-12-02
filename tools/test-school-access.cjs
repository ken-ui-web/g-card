// Reuse the real GAS handlers with the synthetic Sheets fixture. No live users.
const fs = require('node:fs'), Module = require('node:module'), path = require('node:path');
const fixture = fs.readFileSync('tools/test-gas-economy.cjs', 'utf8').split("call('setup');")[0];
const probe = String.raw`
call('setup');
const settings = sheets.get('Settings');
for (const [key,value] of Object.entries({ schoolDomain:'access.example',adminEmails:'teacher@access.example',learningEnabled:'1' })) settings.rows.find(row => row[0] === key)[1] = value;
const headers = vm.runInContext('GC_HEADERS.Users',context);
for (const [email,role] of [['teacher@access.example','admin'],['student@access.example','student']]) sheets.get('Users').rows.push(headers.map(key => ({email,role,name:'Synthetic user',gPoint:10000})[key] ?? ''));
const admin = call('gcSignSession_','teacher@access.example','admin',call('gcSettings_'));
const student = call('gcSignSession_','student@access.example','student',call('gcSettings_'));
const realNow = Date.now;
const at = (time,day='02') => Date.parse('2026-12-'+day+'T'+time+'+09:00');
const dispatch = (action,session,payload={}) => call('gcDispatch_',{action,session,payload});
try {
 Date.now = () => at('10:00:00');
 assert.equal(call('gcSchoolWindow_',at('07:59:59')),false);
 assert.equal(call('gcSchoolWindow_',at('08:00:00')),true);
 assert.equal(call('gcSchoolWindow_',at('15:59:59')),true);
 assert.equal(call('gcSchoolWindow_',at('16:00:00')),false);
 assert.equal(call('gcSchoolWindow_',at('10:00:00','05')),false);
 assert.equal(call('gcSchoolWindow_',at('10:00:00','06')),false);
 // Missing setting defaults to OFF; reads and games work during school hours.
 const initial = dispatch('getSchoolAccess',null);
 assert.equal(initial.enabled,false);
 assert.ok(Date.parse(initial.overrideUntil)>Date.now(),'旧クライアントもOFFを一時許可として理解する');
 assert.ok(dispatch('getBattleMenu',student));
 assert.ok(Array.isArray(dispatch('getPublicShopConfig',null).cards));
 assert.throws(()=>dispatch('adminSetSchoolAccess',student,{enabled:true}),e=>e.code==='FORBIDDEN');
 assert.throws(()=>dispatch('adminSetSchoolAccess',null,{enabled:true}),e=>e.code==='LOGIN_REQUIRED');
 assert.throws(()=>dispatch('adminSetSchoolAccess',admin,{enabled:'true'}),e=>e.code==='BAD_REQUEST');
 assert.throws(()=>dispatch('adminSetSchoolAccess',admin,{enabled:true,minutes:15}),e=>e.code==='BAD_REQUEST');
 assert.throws(()=>dispatch('adminSetSchoolAccess',admin,{minutes:15}),e=>e.code==='BAD_REQUEST');
 assert.equal(dispatch('adminSetSchoolAccess',admin,{enabled:true}).enabled,true);
 assert.equal(call('gcSchoolMatchClosed_',at('09:55:00'),at('10:01:00')),true,'試合途中でのONも学校時間の終了として扱う');
 const blocked = vm.runInContext('GC_SCHOOL_BLOCKED_ACTIONS',context);
 for (const action of blocked) {
   assert.throws(() => dispatch(action,student),e => e.code === 'SCHOOL_TIME_RESTRICTED',action);
 }
 assert.throws(() => dispatch('getPublicShopConfig',null),e=>e.code==='SCHOOL_TIME_RESTRICTED');
 assert.throws(() => dispatch('adminSetSchoolAccess',student,{minutes:15}),e=>e.code==='FORBIDDEN');
 assert.throws(() => dispatch('adminSetSchoolAccess',admin,{minutes:9999}),e=>e.code==='BAD_REQUEST');
 // Public checks never touch Sheets or the global lock.
 const range = Sheet.prototype.getRange, locks = lockCalls;
 Sheet.prototype.getRange = () => { throw Error('Public status must not read Sheets'); };
 assert.equal(dispatch('getSchoolAccess',null).overrideUntil,null);
 Sheet.prototype.getRange = range; assert.equal(lockCalls,locks);
 assert.ok(dispatch('bootstrap',student).profile);
 assert.ok(Array.isArray(dispatch('listTests',student)));
 context.gcExternalSnapshot_ = () => ({code:'synthetic',lessons:[],submissions:[]});
 assert.ok(dispatch('listReflections',student));
 assert.ok(dispatch('syncReflections',student));
 assert.ok(dispatch('getBattleMenu',admin));
 const grant = dispatch('adminSetSchoolAccess',admin,{minutes:15});
 assert.equal(Date.parse(grant.overrideUntil),at('10:15:00'));
 assert.ok(dispatch('getBattleMenu',student));
 Date.now = () => at('10:14:59'); assert.ok(dispatch('getSchoolAccess',null).overrideUntil);
 Date.now = () => at('10:15:00'); assert.equal(dispatch('getSchoolAccess',null).overrideUntil,null);
 assert.throws(()=>dispatch('getBattleMenu',student),e=>e.code==='SCHOOL_TIME_RESTRICTED');
 assert.equal(call('gcSchoolMatchClosed_',at('10:05:00'),at('10:15:01')),true);
 Date.now = () => at('10:20:00'); dispatch('adminSetSchoolAccess',admin,{minutes:60});
 Date.now = () => at('10:25:00'); dispatch('adminSetSchoolAccess',admin,{minutes:0});
 assert.equal(dispatch('getSchoolAccess',null).overrideUntil,null);
 assert.equal(call('gcSchoolMatchClosed_',at('10:21:00'),at('10:25:01')),true);
 assert.equal(call('gcSchoolMatchClosed_',at('07:55:00'),at('08:01:00')),false,'ON以前の時刻をさかのぼって無効にしない');
 assert.equal(call('gcSchoolMatchClosed_',at('07:55:00','03'),at('08:01:00','03')),true);
 assert.equal(call('gcSchoolMatchClosed_',at('17:00:00'),at('18:00:00')),false);
 // Permission spanning 8am keeps a game alive until that permission expires.
 Date.now = () => at('07:55:00','03'); dispatch('adminSetSchoolAccess',admin,{minutes:30});
 assert.equal(call('gcSchoolMatchClosed_',at('07:58:00','03'),at('08:01:00','03')),false);
 assert.equal(call('gcSchoolMatchClosed_',at('07:58:00','03'),at('08:25:00','03')),true);
 Date.now = () => at('16:00:00'); assert.ok(dispatch('getBattleMenu',student));
 Date.now = () => at('10:26:00','03');
 assert.equal(dispatch('adminSetSchoolAccess',admin,{enabled:false}).enabled,false);
 assert.ok(dispatch('getBattleMenu',student));
 assert.equal(call('gcSchoolMatchClosed_',at('07:55:00','03'),Date.now()),false,'OFFでは学校時間による試合無効化を行わない');
 Date.now = () => at('10:27:00','03');
 assert.equal(dispatch('adminSetSchoolAccess',admin,{enabled:true}).overrideUntil,null,'ONにしたときに古い一時許可を復活させない');
 const since = properties.get('GC_SCHOOL_ACCESS_ENABLED_SINCE');
 const renewed = dispatch('adminSetSchoolAccess',admin,{minutes:15});
 Date.now = () => at('10:28:00','03');
 assert.equal(dispatch('adminSetSchoolAccess',admin,{enabled:true}).overrideUntil,renewed.overrideUntil,'ONの再送は許可期限を変えない');
 assert.equal(properties.get('GC_SCHOOL_ACCESS_ENABLED_SINCE'),since);
 assert.equal(dispatch('adminSetSchoolAccess',admin,{enabled:false}).enabled,false);
 assert.equal(dispatch('getSchoolAccess',null).enabled,false,'公開設定の再取得でもOFFを維持する');
 console.log('School access: boundary times, guest endpoints, server enforcement, learning, admin auth, timed grants, revocation, fair closure OK');
} finally { Date.now = realNow; }
`;
const mod = new Module(path.resolve('.tmp/test-school-access.cjs'));
mod.filename = path.resolve('.tmp/test-school-access.cjs'); mod.paths = Module._nodeModulePaths(process.cwd()); mod._compile(fixture + probe, mod.filename);
