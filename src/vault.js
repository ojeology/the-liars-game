// Local collection: unlocks derive from genuine saved achievements, not purchases.
export const VAULT_KEY='biroFlick.vault.v1';
export const PENS=[
 {id:'classic',name:'Classroom Classic',color:'#2d75d5',multiplier:1,perk:'Balanced shot',unlock:'Available from the start'},
 {id:'striker',name:'Power Striker',color:'#ef983b',multiplier:1.08,perk:'+8% shot impulse',unlock:'Win 1 match'},
 {id:'precision',name:'Quiet Scholar',color:'#8f68d7',multiplier:.94,perk:'−6% shot impulse for a gentler touch',unlock:'Complete a daily challenge'}
];
export const COLORS=['#2d75d5','#ef983b','#8f68d7','#36b895','#f05c74','#efca59'];
export function unlocked(p,stats){return p.id==='classic'||p.id==='striker'&&stats.stats.wins>=1||p.id==='precision'&&Object.values(stats.daily).some(d=>d&&d.completed===true)}
export class Vault{
 constructor(storage,progress){this.storage=storage;this.progress=progress;this.equipped='classic';this.color=null;try{const v=JSON.parse(storage?.getItem(VAULT_KEY)||'{}');if(PENS.some(p=>p.id===v.equipped&&unlocked(p,progress.data)))this.equipped=v.equipped;if(COLORS.includes(v.color))this.color=v.color}catch{}}
 get pen(){return PENS.find(p=>p.id===this.equipped)||PENS[0]}
 get paint(){return this.color||this.pen.color}
 select(id){let p=PENS.find(x=>x.id===id);if(!p||!unlocked(p,this.progress.data))return false;this.equipped=id;this.color=null;this.save();return true}
 paintPen(color){if(!COLORS.includes(color))return false;this.color=color;this.save();return true}
 save(){try{this.storage?.setItem(VAULT_KEY,JSON.stringify({equipped:this.equipped,color:this.color}))}catch{}}
}
