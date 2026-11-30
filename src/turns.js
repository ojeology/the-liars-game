import {CFG} from './config.js?v=20';
// Deadline uses wall-clock milliseconds; only armed during decision phases.
export class TurnManager{
 constructor(seconds=CFG.turnSeconds,humanSeconds=seconds===CFG.turnSeconds?CFG.humanTurnSeconds:seconds){this.seconds=seconds;this.humanSeconds=humanSeconds;this.reset()}
 reset(){this.owner=null;this.deadline=null;this.bonusOwner=null;this.bonusRemaining=0;this.timeouts=0}
 start(player,now){this.owner=player;this.deadline=now+(player===0?this.humanSeconds:this.seconds)*1000}
 remaining(now){return this.deadline===null?null:Math.max(0,(this.deadline-now)/1000)}
 expired(now){return this.deadline!==null&&now>=this.deadline}
 commit(){this.deadline=null;this.owner=null}
 timeout(){if(this.owner===null)return null;let failed=this.owner;this.commit();this.bonusOwner=1-failed;this.bonusRemaining=2;this.timeouts++;return this.bonusOwner}
 finishMove(player){if(this.bonusOwner===player&&this.bonusRemaining>0){this.bonusRemaining--;if(this.bonusRemaining>0)return player;this.bonusOwner=null;return 1-player}return CFG.turnRule==='retain'?player:1-player}
}
