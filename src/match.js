// After a non-eliminating shot, the turn alternates; change turnRule to 'retain'.
import {CFG} from './config.js?v=10';
export class Match{
 constructor(random=Math.random){this.random=random;this.reset()}
 reset(){this.scores=[0,0];this.round=1;this.starter=this.random()<.5?0:1;this.striker=this.starter;this.phase='placement';this.winner=null;this.draw=false;}
 defender(){return 1-this.striker}
 beginShot(){if(this.phase!=='aim')return false;this.phase='moving';return true}
 nextTurn(){if(CFG.turnRule==='alternate')this.striker=1-this.striker;this.phase='aim'}
 finishRound(out){this.draw=out[0]&&out[1];this.winner=this.draw?null:(out[0]?1:0);if(this.winner!==null)this.scores[this.winner]++;this.phase=this.winner!==null&&this.scores[this.winner]>=2?'matchover':'roundover';}
 nextRound(){if(this.phase!=='roundover')return false;if(!this.draw){this.round++;this.starter=1-this.starter}this.striker=this.starter;this.phase='placement';return true;}
}
