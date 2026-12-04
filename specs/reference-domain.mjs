/** Reference models only; DB atomicity and native correctness remain unverified. */
export function groupSwap(board,columns,source,target){
 const n=board.length;if(!Number.isInteger(columns)||columns<2||n%columns||!Number.isInteger(source)||!Number.isInteger(target)||source<0||target<0||source>=n||target>=n||source===target)return {board:board.slice(),cost:0};
 const rows=n/columns,xy=i=>[i%columns,Math.floor(i/columns)];
 function connected(a,b){const [ax,ay]=xy(a),[bx,by]=xy(b),[px,py]=xy(board[a]),[qx,qy]=xy(board[b]);return Math.abs(bx-ax)+Math.abs(by-ay)===1&&bx-ax===qx-px&&by-ay===qy-py;}
 const group=new Set([source]),queue=[source];
 for(let k=0;k<queue.length;k++){const a=queue[k],[x,y]=xy(a);for(const [nx,ny] of [[x-1,y],[x+1,y],[x,y-1],[x,y+1]]){if(nx<0||nx>=columns||ny<0||ny>=rows)continue;const b=ny*columns+nx;if(!group.has(b)&&connected(a,b)){group.add(b);queue.push(b);}}}
 const [sx,sy]=xy(source),[tx,ty]=xy(target),dx=tx-sx,dy=ty-sy;
 const pairs=[];for(const a of group){const [x,y]=xy(a),nx=x+dx,ny=y+dy;if(nx<0||nx>=columns||ny<0||ny>=rows)return {board:board.slice(),cost:0};const b=ny*columns+nx;if(group.has(b))return {board:board.slice(),cost:0};pairs.push([a,b]);}
 const out=board.slice();for(const [a,b] of pairs){out[a]=board[b];out[b]=board[a];}return {board:out,cost:pairs.length};
}
export function ledgerStep(state,event){
 const s={...state,decisions:{...state.decisions}};
 if(!Number.isSafeInteger(s.budget)||s.budget<0||!Number.isSafeInteger(s.spent)||!Number.isSafeInteger(s.reserved)||s.spent<0||s.reserved<0||s.spent>s.budget-s.reserved)throw Error("invalid ledger");
 const d=s.decisions[event.id];
 if(event.type==="reserve"){
  if(d)return s;
  if(!Number.isSafeInteger(event.amount)||event.amount<0||event.amount>s.budget-s.spent-s.reserved||!event.eligible)return s;
  s.reserved+=event.amount;s.decisions[event.id]={amount:event.amount,state:"reserved"};return s;
 }
 if(!d||d.state!=="reserved")return s;
 if(event.type==="settle"&&event.verified){s.reserved-=d.amount;s.spent+=d.amount;s.decisions[event.id]={...d,state:"settled"};}
 else if(event.type==="release"){s.reserved-=d.amount;s.decisions[event.id]={...d,state:"released"};}
 return s;
}
export function leaguePoints(referenceMs,elapsedMs){
 if(!Number.isSafeInteger(referenceMs)||referenceMs<=0||!Number.isSafeInteger(elapsedMs)||elapsedMs<=0)throw Error("invalid time");
 return Number((1000n*BigInt(referenceMs)/BigInt(elapsedMs))>1000n?1000n:(1000n*BigInt(referenceMs)/BigInt(elapsedMs)));
}
