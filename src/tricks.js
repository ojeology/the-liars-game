// Records verified collision facts, not intentions. One notification per label per shot.
export class ShotLog{
 constructor(striker,power,intended){this.striker=striker;this.power=power;this.intended=intended;this.rails=0;this.railSides=new Set();this.contacts=0;this.lastRail=-10;this.lastPen=-10;this.labels=new Set()}
 rail(t,side){if(t-this.lastRail>.18){this.rails++;if(side)this.railSides.add(side);this.lastRail=t}}
 pen(t,region,speed,spin){if(t-this.lastPen<.18)return [];this.lastPen=t;this.contacts++;let found=[];const award=(name,ok)=>{if(ok&&!this.labels.has(name)){this.labels.add(name);found.push(name)}};
 award('BANK MASTER',this.rails>=1);award('DOUBLE RAIL',this.railSides.size>=2);award('PRECISION STRIKE',this.intended!==null&&region===this.intended);award('POWER SHOT',this.power>=.85&&speed>=5);award('PERFECT CONTROL',this.intended!==null&&region===this.intended&&this.power>=.3&&this.power<=.6);award('CHAIN REACTION',this.contacts>=2);award('TIP SPIN',region==='tip'&&spin>=2);return found}
}
export function regionAt(localX){return localX>.21?'tip':localX<-.21?'cap':'barrel'}
