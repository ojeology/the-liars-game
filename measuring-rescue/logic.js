export const DURATION=60;
export const CAPACITIES=[30,20,10];
export const TARGET=[30,20,0];
export function initial(){return {reservoir:50,jugs:[0,0,0],phase:'ready',remaining:DURATION,elapsed:0,selected:null}}
export function transfer(state,index){if(state.phase!=='playing'||!Number.isInteger(index)||index<0||index>=3)return {changed:false,message:'Wait for the rescue to begin.'};let before=state.jugs[index],cap=CAPACITIES[index],quantity;if(before>0){quantity=before;state.reservoir+=quantity;state.jugs[index]=0;state.selected=index;return {changed:true,direction:'return',quantity,message:`Returned ${quantity} kg to the reservoir.`}}quantity=Math.min(cap,state.reservoir);if(quantity<=0)return {changed:false,message:'The reservoir is empty. Tap a filled jug to return its water.'};state.reservoir-=quantity;state.jugs[index]+=quantity;state.selected=index;return {changed:true,direction:'fill',quantity,message:quantity===cap?'Jug filled!':`Poured the remaining ${quantity} kg.`}}
export function won(state){return state.jugs.every((n,i)=>n===TARGET[i])&&state.reservoir===0}
