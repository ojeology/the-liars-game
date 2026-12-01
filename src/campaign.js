export const OPPONENTS=[{name:'THE LOUSY BOY',error:.26},{name:'THE WISE KID',error:.16},{name:'CLASSROOM RIVAL',error:.09},{name:'CLASS CAPTAIN',error:.035}];
const KEY='biroFlick.campaign.v1';
export class Campaign{
 constructor(storage){this.storage=storage;this.defeated=0;this.nickname='';this.finish='solid';this.tip='metal';this.grip='classic';this.pattern='plain';this.seenIntro=false;try{let v=JSON.parse(storage?.getItem(KEY)||'{}');this.defeated=Number.isInteger(v.defeated)?Math.max(0,Math.min(4,v.defeated)):0;this.nickname=typeof v.nickname==='string'?v.nickname.slice(0,18):'';for(let [k,opts] of Object.entries({finish:['solid','transparent'],tip:['metal','dark'],grip:['classic','sport'],pattern:['plain','stripe']}))if(opts.includes(v[k]))this[k]=v[k];this.seenIntro=v.seenIntro===true}catch{}}
 get index(){return Math.min(3,this.defeated)}
 win(index){if(index===this.defeated&&this.defeated<4){this.defeated++;this.save();return true}return false}
 save(){try{this.storage?.setItem(KEY,JSON.stringify({defeated:this.defeated,nickname:this.nickname,finish:this.finish,tip:this.tip,grip:this.grip,pattern:this.pattern,seenIntro:this.seenIntro}))}catch{}}
}
