"use strict";
const assert=require("node:assert/strict");
const fs=require("node:fs");
const vm=require("node:vm");
const html=fs.readFileSync("index.html","utf8");
const a=html.indexOf("    function sleepMinutes(time) {");
const b=html.indexOf("    // Suggest the same time as yesterday",a);
assert(a>=0&&b>a,"Cannot find actual sleep onset source helper");
const qstart=html.indexOf("    function getSleepQuality(dateKey) {");
const qend=html.indexOf("    function conciseDuration(minutes)",qstart);
assert(qstart>=0&&qend>qstart,"Cannot find actual sleep score formula");
const dataset={
 "2026-12-06":{bedTime:"19:55",asleepTime:"21:40",wakeTime:"08:05"},
 "2026-12-07":{bedTime:"19:50",asleepTime:"20:35",wakeTime:"07:25",
  napStart:"12:50",napEnd:"14:30"},
 "2026-12-08":{wakeTime:"07:05",napStart:"12:50",napEnd:"14:30"}
};
const context={
 getSleepRecord(date){return dataset[date]||{};},
 shiftSleepDate(date,offset){
  const dt=new Date(date+"T12:00:00Z");
  dt.setUTCDate(dt.getUTCDate()+offset);
  return dt.toISOString().slice(0,10);
 },
 nightDuration(){return 600;},
 sleepObservedAwake(){return null;},
 nightDurationGross(){return 600;},
 napIntervals(row){
  return {complete:true,total:100,intervals:[{start:770,end:870}]};
 },
 sleepRecommendation(){return {min:660,max:840,label:"1~2세 권고 11~14시간"};},
 sleepSpecialDay(){return false;},
 formatDuration(n){return Math.floor(n/60)+"시간 "+n%60+"분";},
 SLEEP_META_KEYS:[],Date,Math,Number,String,Array,Object
};
vm.runInNewContext(html.slice(a,b)+"\n"+html.slice(qstart,qend)+
 "\nglobalThis.testSleep={sleepOnsetLatency,sleepDayLabel,getSleepQuality};",context);
const {sleepOnsetLatency,sleepDayLabel,getSleepQuality}=context.testSleep;
assert.equal(sleepOnsetLatency("19:55","21:40"),105);
assert.equal(sleepOnsetLatency("19:50","20:35"),45);
assert.equal(sleepOnsetLatency("23:50","00:20"),30);
assert.equal(sleepOnsetLatency("19:50","07:00"),null,"implausible next-day onset excluded");
assert.equal(sleepDayLabel("2026-12-07"),"12/7");
const q7=getSleepQuality("2026-12-07");
const q8=getSleepQuality("2026-12-08");
assert.equal(q7.latency,105,"Dec 7's sleep score evaluates Dec 6 bedtime");
assert.equal(q8.latency,45,"Dec 8's sleep score evaluates Dec 7 bedtime");
const score7=q7.breakdown.find(x=>x.key==="latency");
const score8=q8.breakdown.find(x=>x.key==="latency");
assert(score7&&score8);
assert.equal(score7.title,"입실 후 잠들기 · 12/6 밤");
assert.equal(score7.value,"19:55 → 21:40 · 105분");
assert.equal(score8.title,"입실 후 잠들기 · 12/7 밤");
assert.equal(score8.value,"19:50 → 20:35 · 45분");
assert(html.includes('const tonightLatency=sleepOnsetLatency(today.bedTime,today.asleepTime);'),
 "Today's 45-minute onset must display separately from yesterday's score");
assert(html.includes("scoreDateExplanation+tonightExplanation+metrics"),
 "The evaluation date warning and current-night duration are displayed above score factors");
console.log("PASS sleep onset: Dec 6=105 min for Dec 7 score; Dec 7=45 min for Dec 8 score");
console.log("PASS sleep onset: score factor labels reference evening source date and today's onset is separately shown");
