"use strict";
const assert=require("node:assert/strict"),fs=require("node:fs"),vm=require("node:vm");
const script=fs.readFileSync("time-picker-ui.js","utf8");
const css=fs.readFileSync("time-picker-ui.css","utf8");
const illness=fs.readFileSync("illness-care.js","utf8");
const index=fs.readFileSync("index.html","utf8");
let globalDocument=null;
class FakeEvent{
 constructor(type,{bubbles=false}={}){this.type=type;this.bubbles=bubbles;}
 preventDefault(){this.prevented=true;}
 stopPropagation(){this.stopped=true;}
}
class Element{
 constructor(tagName,doc){
  this.tagName=tagName.toUpperCase();this.ownerDocument=doc;this.dataset={};
  this.value="";this.type="";this.name="";this.required=false;this.hidden=false;
  this.children=[];this.events={};this.attributes={};this.options=[];
  this.className="";this.classList={add:name=>this.className+=" "+name};
  this.selectionStart=0;this.selectionEnd=0;
 }
 select(){this.selectionStart=0;this.selectionEnd=this.value.length;}
 setSelectionRange(start,end){this.selectionStart=start;this.selectionEnd=end;}
 append(...els){
  for(const el of els){this.children.push(el);el.parentElement=this;
   if(this.tagName==="SELECT"&&el.tagName==="OPTION")this.options.push(el);}
 }
 setAttribute(name,value){this.attributes[name]=String(value);}
 getAttribute(name){return this.attributes[name];}
 addEventListener(type,fn){(this.events[type]??=[]).push(fn);}
 dispatchEvent(event){for(const fn of this.events[event.type]||[])fn(event);return true;}
 closest(){return null;}
 matches(selector){return this.tagName==="INPUT"&&
   ["datetime-local","time"].includes(this.type)&&selector.includes("datetime-local");}
 insertAdjacentElement(where,el){assert.equal(where,"afterend");this.inserted=el;}
}
const doc={createElement:tag=>new Element(tag,doc)};
const win={document:doc};
let clockNow=0,timerId=0;
const timers=new Map();
const schedule=(fn,delay=0)=>{
 const id=++timerId;timers.set(id,{at:clockNow+delay,fn});return id;
};
const cancel=id=>timers.delete(id);
const advance=duration=>{
 const target=clockNow+duration;
 while(true){
  const next=[...timers.entries()].sort((a,b)=>a[1].at-b[1].at)[0];
  if(!next||next[1].at>target)break;
  clockNow=next[1].at;timers.delete(next[0]);next[1].fn();
 }
 clockNow=target;
};
class ClockDate extends Date{static now(){return clockNow;}}
vm.runInNewContext(script,{window:win,document:doc,Date:ClockDate,JSON,String,Number,Array,Object,Event:FakeEvent,
 setTimeout:schedule,clearTimeout:cancel});
const picker=win.YuhaTimePicker;
assert(picker);
const simple=v=>JSON.parse(JSON.stringify(v));
assert.deepEqual(simple(picker.parseClock("2026-11-21T00:00",true)),
 {date:"2026-11-21",period:"am",hour:0,minute:0});
assert.deepEqual(simple(picker.parseClock("2026-11-21T12:30",true)),
 {date:"2026-11-21",period:"pm",hour:12,minute:30});
assert.deepEqual(simple(picker.parseClock("23:59",false)),
 {date:"",period:"pm",hour:23,minute:59});
assert.equal(picker.composeClock("2026-11-21","am",0,0,true),"2026-11-21T00:00");
assert.equal(picker.composeClock("2026-11-21","pm",12,0,true),"2026-11-21T12:00");
assert.equal(picker.composeClock("2026-11-21","pm",21,37,true),"2026-11-21T21:37");
assert.equal(picker.composeClock("","pm",21,37,false),"21:37");
assert.equal(picker.composeClock("","am",9,37,true),"","invalid date must not fabricate a date");
assert.equal(picker.parseClock("12:99",false),null,"invalid minutes rejected");
assert.equal(picker.getMinuteStep(),5,"default shared step is 5 minutes until DB read");
assert.deepEqual(simple(picker.minuteStepOptions),[1,2,3,5,10,15,20,30]);
assert.equal(picker.setMinuteStep(7),false);
assert.equal(picker.setMinuteStep(5),true);
assert.deepEqual(simple(picker.interpretHour("23","am")),{hour:23,period:"pm",converted:true});
assert.deepEqual(simple(picker.interpretHour("00","pm")),{hour:0,period:"am",converted:true});
assert.equal(picker.interpretHour("24","am"),null);
console.log("PASS time: visible 00–23 hours, midnight/noon and 24-hour roundtrip");
function field(type,name,value,required=true){
 const el=new Element("input",doc);el.type=type;el.name=name;el.value=value;el.required=required;
 return el;
}
function tap(button){button.dispatchEvent(new FakeEvent("click"));}
(function testMedicationAndTemperatureUI(){
 const dose=field("datetime-local","at","2026-11-21T09:25");
 assert.equal(picker.enhance(dose),1);
 assert.equal(picker.enhance(dose),0,"cannot duplicate picker on repeated render");
 assert.equal(dose.name,"at","form submission field name remains unchanged");
 assert.equal(dose.hidden,true);
 const ui=dose._yuhaTimeControls;
 assert.equal(ui.hour.tagName,"INPUT");
 assert.equal(ui.minute.tagName,"INPUT");
 assert.equal(ui.hour.type,"text");
 assert.equal(ui.minute.type,"text");
 assert.equal(ui.hour.inputMode,"numeric");
 assert.equal(ui.minute.inputMode,"numeric");
 const allNodes=(node)=>[node,...(node.children||[]).flatMap(allNodes)];
 assert(!allNodes(ui.ui).some(n=>n.tagName==="SELECT"),
  "Neither hour nor minute may open a fullscreen native mobile dropdown");
 const hourButtons=ui.hour.parentElement.children, minuteButtons=ui.minute.parentElement.children;
 assert.equal(hourButtons[0].dataset.timeStep,"minus");
 assert.equal(hourButtons[2].dataset.timeStep,"plus");
 assert.equal(ui.dateInput.required,true,"native required moves to visible date input");
 assert.equal(ui.buttons.am.button.getAttribute("aria-pressed"),"true");
 assert.equal(ui.buttons.pm.button.getAttribute("aria-pressed"),"false");
 assert(ui.buttons.am.status.textContent.includes("✓ 선택됨"));
 assert(ui.status.textContent.includes("09:25 (오전)"));
 assert(ui.buttons.am.button.dataset.yuhaEditable==="true",
  "AM/PM tap is an active unsaved draft; cloud refresh must not reset it");
 tap(ui.buttons.pm.button);
 assert.equal(dose.value,"2026-11-21T21:25");
 assert.equal(ui.buttons.pm.button.getAttribute("aria-pressed"),"true");
 assert(ui.buttons.pm.status.textContent.includes("✓ 선택됨"));
 assert.equal(ui.hour.value,"21","PM shortcut displays 21, never 09");
 assert(ui.status.textContent.includes("21:25 (오후)"));
 ui.hour.value="12";ui.minute.value="05";
 ui.hour.dispatchEvent(new FakeEvent("change"));
 assert.equal(dose.value,"2026-11-21T12:05","12 PM is 12:xx not 00:xx");
 tap(ui.buttons.am.button);
 assert.equal(dose.value,"2026-11-21T00:05","12 AM is 00:xx");
 tap(hourButtons[2]);
 assert.equal(dose.value,"2026-11-21T01:05","hour + increments 00 to 01");
 tap(hourButtons[0]);
 assert.equal(dose.value,"2026-11-21T00:05","hour - decrements 01 to 00");
 ui.minute.value="55";ui.minute.dispatchEvent(new FakeEvent("change"));
 tap(minuteButtons[2]);
 assert.equal(dose.value,"2026-11-21T00:00","default minute +5 wraps 55 to 00");
 tap(minuteButtons[0]);
 assert.equal(dose.value,"2026-11-21T00:55","default minute -5 wraps 00 to 55");
 ui.minute.value="59";ui.minute.dispatchEvent(new FakeEvent("change"));
 tap(minuteButtons[2]);
 assert.equal(dose.value,"2026-11-21T00:04","minute wrap works for non-aligned minute");
 tap(minuteButtons[0]);
 assert.equal(dose.value,"2026-11-21T00:59","minute wrap reverses for arbitrary minutes");
 ui.minute.value="99";ui.minute.dispatchEvent(new FakeEvent("input"));
 assert.equal(dose.value,"","invalid minute cannot silently save prior time");
 assert.equal(ui.minute.getAttribute("aria-invalid"),"true");
 assert(ui.status.textContent.includes("00–59"),"invalid minute has inline feedback");
 ui.minute.value="43";ui.minute.dispatchEvent(new FakeEvent("input"));
 assert.equal(dose.value,"2026-11-21T00:43","valid correction restores form value");
 dose.value="2026-11-21T23:43";
 assert.equal(picker.sync(dose),true);
 assert.equal(ui.buttons.pm.button.getAttribute("aria-pressed"),"true");
 assert.equal(ui.hour.value,"23");assert.equal(ui.minute.value,"43");
 assert(ui.status.textContent.includes("23:43 (오후)"),"now button displays 24-hour source time");
 console.log("PASS time: selected state, aria-pressed, text checkmark, preview and dose-now sync");
})();
(function testTapReplacementAndTwentyFourHourEntry(){
 const entry=field("datetime-local","at","2026-11-21T09:15");
 picker.enhance(entry);const c=entry._yuhaTimeControls;
 c.hour.dispatchEvent(new FakeEvent("focus"));
 assert.equal(c.hour.selectionStart,0);
 assert.equal(c.hour.selectionEnd,2,"focusing automatically selects proposed hour");
 c.hour.selectionStart=1;c.hour.selectionEnd=1;
 c.hour.dispatchEvent(new FakeEvent("click"));
 assert.equal(c.hour.selectionStart,0);
 assert.equal(c.hour.selectionEnd,2,"tapping proposed hour selects all");
 c.minute.dispatchEvent(new FakeEvent("pointerup"));
 assert.equal(c.minute.selectionStart,0);
 assert.equal(c.minute.selectionEnd,2,"tapping proposed minute selects all");
 c.hour.value="23";c.hour.dispatchEvent(new FakeEvent("input"));
 assert.equal(entry.value,"2026-11-21T23:15");
 assert.equal(c.hour.value,"23","typing 23 must stay 23");
 assert.equal(c.buttons.pm.button.getAttribute("aria-pressed"),"true");
 assert(c.status.textContent.includes("23:15 (오후)"));
 c.hour.value="00";c.hour.dispatchEvent(new FakeEvent("input"));
 assert.equal(entry.value,"2026-11-21T00:15");
 assert.equal(c.buttons.am.button.getAttribute("aria-pressed"),"true");
 c.hour.value="18";c.hour.dispatchEvent(new FakeEvent("input"));
 assert.equal(entry.value,"2026-11-21T18:15");
 c.hour.value="24";c.hour.dispatchEvent(new FakeEvent("input"));
 assert.equal(entry.value,"","hour 24 is not a valid entry");
 c.hour.value="11";c.hour.dispatchEvent(new FakeEvent("input"));
 assert.equal(entry.value,"2026-11-21T11:15","typing 11 means 11 AM in 24-hour mode");
 entry.value="2026-11-21T11:15";picker.sync(entry);
 tap(c.hour.parentElement.children[2]);
 assert.equal(entry.value,"2026-11-21T12:15","11 AM plus one hour is 12 PM");
 tap(c.hour.parentElement.children[0]);
 assert.equal(entry.value,"2026-11-21T11:15","12 PM minus one hour returns 11 AM");
 console.log("PASS time picker: focus/tap selects entire text and 23/00/18 hours infer period");
})();
(function testVisibleNineteenFiftyAcrossRenders(){
 const input=field("time","sleepModalInput","19:50",false);
 picker.enhance(input);const c=input._yuhaTimeControls;
 assert.equal(c.hour.value,"19","19:50 must display the original 19, never 07");
 assert.equal(c.minute.value,"50");
 assert.equal(c.buttons.pm.button.getAttribute("aria-pressed"),"true");
 assert(c.status.textContent.includes("19:50 (오후)"));
 c.hour.dispatchEvent(new FakeEvent("focus"));
 assert.equal(c.hour.selectionEnd,2,"19 is fully selected for overwrite");
 c.hour.value="19";c.hour.dispatchEvent(new FakeEvent("input"));
 assert.equal(c.hour.value,"19","direct entry 19 remains 19 after commit");
 assert.equal(input.value,"19:50");
 picker.sync(input);
 assert.equal(c.hour.value,"19","sync from saved sleep record still displays 19");
 tap(c.hour.parentElement.children[2]);
 assert.equal(input.value,"20:50","hour +1 advances 19 to 20");
 assert.equal(c.hour.value,"20");
 tap(c.hour.parentElement.children[0]);
 assert.equal(input.value,"19:50");
 tap(c.buttons.am.button);
 assert.equal(input.value,"07:50","AM shortcut changes both source and visible number");
 assert.equal(c.hour.value,"07");
 tap(c.buttons.pm.button);
 assert.equal(input.value,"19:50","PM shortcut restores explicit 19 hour");
 assert.equal(c.hour.value,"19");
 input.value="23:55";picker.sync(input);
 tap(c.hour.parentElement.children[2]);
 assert.equal(input.value,"00:55","23 +1 wraps at midnight");
 assert.equal(c.hour.value,"00");
 tap(c.hour.parentElement.children[0]);
 assert.equal(input.value,"23:55","00 -1 returns to 23");
 console.log("PASS time: 19:50 displayed as 19:50, edit/reload retains 24h and hour steps cross midnight");
})();
(function testMinuteIncrementAndHeldAcceleration(){
 const entry=field("time","sleepModalInput","23:55",false);
 picker.enhance(entry);const c=entry._yuhaTimeControls;
 const steps=c.minute.parentElement.children;
 assert.equal(picker.setMinuteStep(10),true);
 tap(steps[2]);
 assert.equal(entry.value,"23:05","shared 10-minute increment wraps minute counter");
 tap(steps[0]);
 assert.equal(entry.value,"23:55","decrement wraps back to 55");
 assert.equal(picker.setMinuteStep(5),true);
 let changed=0;entry.addEventListener("change",()=>changed++);
 steps[2].dispatchEvent(new FakeEvent("pointerdown"));
 advance(359);
 assert.equal(entry.value,"23:55","short press does not repeat before 360ms");
 advance(1);
 assert.equal(entry.value,"23:00");
 const start=changed;
 advance(900);const early=changed-start;
 advance(900);const later=changed-start-early;
 assert(later>early,"continued holding accelerates repeat frequency");
 const stoppedAt=entry.value;
 steps[2].dispatchEvent(new FakeEvent("pointerup"));
 advance(150); // browsers may deliver synthetic click in a later macrotask
 tap(steps[2]);
 assert.equal(entry.value,stoppedAt,"delayed pointer-generated click after long hold must not add a step");
 advance(240);
 assert.equal(entry.value,stoppedAt,"release cancels repeating timer");
 steps[0].dispatchEvent(new FakeEvent("pointerdown"));
 advance(80);
 steps[0].dispatchEvent(new FakeEvent("pointerup"));
 tap(steps[0]);
 assert.equal(Number(entry.value.slice(-2)),(Number(stoppedAt.slice(-2))+55)%60);
 console.log("PASS time picker: configurable minute increment, accelerated hold and release safety");
})();
(function testTemperatureAndOptionalEndDate(){
 const temp=field("datetime-local","at","2026-11-21T18:45");
 picker.enhance(temp);
 const ui=temp._yuhaTimeControls;
 assert.equal(ui.hour.value,"18","existing evening fever timestamp displays 18");
 assert(ui.status.textContent.includes("18:45 (오후)"));
 ui.dateInput.value="2026-11-20";
 ui.dateInput.dispatchEvent(new FakeEvent("change"));
 assert.equal(temp.value,"2026-11-20T18:45","date change retains exact hour/minute");
 ui.minute.value="37";ui.minute.dispatchEvent(new FakeEvent("change"));
 assert.equal(temp.value,"2026-11-20T18:37");
 const optional=field("datetime-local","endsAt","",false);
 picker.enhance(optional);
 assert.equal(optional.value,"","optional end date never filled automatically");
 tap(optional._yuhaTimeControls.buttons.pm.button);
 assert.equal(optional.value,"","period alone cannot invent an end date");
 optional._yuhaTimeControls.dateInput.value="2026-11-22";
 optional._yuhaTimeControls.dateInput.dispatchEvent(new FakeEvent("change"));
 assert.equal(optional.value,"2026-11-22T21:00","optional end set only when user supplies a date");
 console.log("PASS time: fever timestamp remains stable; optional time does not save accidentally");
})();
(function testSleepTimeModal(){
 const input=field("time","sleepModalInput","21:08",false);
 picker.enhance(input);
 const ui=input._yuhaTimeControls;
 assert.equal(ui.buttons.pm.button.getAttribute("aria-pressed"),"true");
 assert.equal(ui.hour.value,"21","existing sleep time stays 21, never 09");
 assert(ui.status.textContent.includes("21:08 (오후)"));
 tap(ui.buttons.am.button);
 assert.equal(input.value,"09:08","existing sleep flow still gets HH:mm");
 input.value="07:25";picker.sync(input);
 assert(ui.status.textContent.includes("07:25 (오전)"));
 assert(index.includes("window.YuhaTimePicker?.enhance(sleepTimeField)"));
 assert(index.includes("window.YuhaTimePicker?.sync(sleepTimeField)"));
 console.log("PASS time: sleep modal displays 24-hour hours and preserves HH:mm");
})();
assert(illness.includes("window.YuhaTimePicker?.enhance(root)"));
assert(illness.includes("window.YuhaTimePicker?.refresh(root)"));
assert(index.includes("time-picker-ui.js?v=")&&index.includes("time-picker-ui.css?v="));
assert(index.includes('id="timeMinuteStepSettings"'),"shared minute step exists in settings tab");
assert(index.includes("saveTimePickerSettings")&&index.includes("getTimePickerSettings"),
 "settings edits must roundtrip through shared DB");
assert(!script.includes("localStorage"),"minute settings must not be stored as a device-only preference");
assert(css.includes('.yuha-time-period-btn[data-selected="true"]'));
assert(css.includes('border:2px solid #083c31')&&css.includes("✓ 선택됨")===false,
 "selection has a bold border and a separate JS-generated check mark");
assert(!script.includes('doc.createElement("select")'),
 "time controls must never use fullscreen native hour/minute dropdowns");
assert(css.includes("height:40px")&&css.includes("min-height:37px"),
 "compact mobile stepper and AM/PM buttons must replace tall UI");
assert(script.includes('mark.textContent=active?"✓ 선택됨":"선택"'));
console.log("PASS time picker: integration and unmistakable selected-state styles");
