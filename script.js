/*
  CHESS ARENA 2.0
  Configure SUPABASE_URL and SUPABASE_ANON_KEY below.
  Only the publishable/anon key belongs in browser code. Never use service_role/secret keys here.
*/
const SUPABASE_URL = "https://kthdpdpiffgqhabtylls.supabase.co";
const SUPABASE_ANON_KEY = "sb_publishable_1s4h2WcPsbHJv-mVIj_Srw_CkWHvMoM";
const supabaseReady = window.supabase && SUPABASE_URL.startsWith("https://") && !SUPABASE_URL.includes("YOUR_") && !SUPABASE_ANON_KEY.includes("YOUR_");
const supabaseClient = supabaseReady
  ? window.supabase.createClient(SUPABASE_URL, SUPABASE_ANON_KEY)
  : null;

const game = new Chess();
const board = document.getElementById("board");
const level = document.getElementById("level");
const glyph = {wk:"♔",wq:"♕",wr:"♖",wb:"♗",wn:"♘",wp:"♙",bk:"♚",bq:"♛",br:"♜",bb:"♝",bn:"♞",bp:"♟"};
const values = {p:100,n:310,b:330,r:500,q:900,k:20000};
let selected=null, targets=[], flipped=false, thinking=false, gameOver=false, lastMove=null, botTimer=null;
let stats=JSON.parse(localStorage.getItem("ca2-stats")||'{"games":0,"wins":0,"rating":1000,"name":"Guest"}');
let isLogin=false;

function saveStats(){localStorage.setItem("ca2-stats",JSON.stringify(stats));updateStats();}
function updateStats(){
  document.getElementById("rating").textContent=stats.rating;
  document.getElementById("player-elo").textContent=stats.rating+" ELO";
  document.getElementById("games").textContent=stats.games;
  document.getElementById("wins").textContent=stats.wins;
  document.getElementById("winrate").textContent=stats.games?Math.round(stats.wins/stats.games*100)+"%":"—";
  document.getElementById("player-name").textContent=(stats.name||"Guest").toUpperCase();
}
function toast(message){const el=document.getElementById("toast");el.textContent=message;el.classList.add("show");clearTimeout(toast.timer);toast.timer=setTimeout(()=>el.classList.remove("show"),2600);}
function render(){
  board.innerHTML="";
  const files=flipped?["h","g","f","e","d","c","b","a"]:["a","b","c","d","e","f","g","h"];
  const ranks=flipped?[1,2,3,4,5,6,7,8]:[8,7,6,5,4,3,2,1];
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){
    const square=files[c]+ranks[r],piece=game.get(square);
    const cell=document.createElement("button");
    cell.type="button";cell.className="square "+(((files[c].charCodeAt(0)-97)+ranks[r])%2===0?"light":"dark");
    cell.setAttribute("aria-label",square+(piece?", "+piece.color+" "+piece.type:""));
    if(selected===square)cell.classList.add("selected");
    if(lastMove&&(lastMove.from===square||lastMove.to===square))cell.classList.add("last-move");
    if(targets.includes(square))cell.classList.add(piece?"capture-hint":"hint");
    if(piece){const span=document.createElement("span");span.className="piece "+(piece.color==="w"?"white-piece":"black-piece");span.textContent=glyph[piece.color+piece.type];cell.appendChild(span);}
    if(c===0||r===7){const coord=document.createElement("span");coord.className="coord";coord.textContent=c===0?ranks[r]:files[c];cell.appendChild(coord);}
    cell.addEventListener("click",()=>playSquare(square));board.appendChild(cell);
  }
  showMoves();updateTurn();
}
function playSquare(square){
  if(thinking||gameOver||game.turn()!=="w")return;
  const piece=game.get(square);
  if(selected&&targets.includes(square)){
    let move=game.move({from:selected,to:square,promotion:"q"});
    if(move){lastMove={from:move.from,to:move.to};selected=null;targets=[];render();checkGame();if(!gameOver)computerMove();return;}
  }
  if(piece&&piece.color==="w"){selected=square;targets=game.moves({square,verbose:true}).map(m=>m.to);}
  else{selected=null;targets=[];}
  render();
}
function showMoves(){
  const history=game.history(),list=document.getElementById("moves");
  document.getElementById("move-count").textContent=history.length+" PLY";
  if(!history.length){list.innerHTML='<p class="empty">Your moves will appear here.</p>';return;}
  let html="";for(let i=0;i<history.length;i+=2)html+=`<div class="move-line"><span>${i/2+1}.</span><span>${history[i]||""}</span><span>${history[i+1]||""}</span></div>`;
  list.innerHTML=html;list.scrollTop=list.scrollHeight;
}
function updateTurn(){
  const white=game.turn()==="w";
  document.getElementById("turn").textContent=gameOver?"GAME OVER":white?"WHITE TO MOVE":"BLACK TO MOVE";
  document.getElementById("player-turn").textContent=white?"White · Your turn":"White · Waiting";
  if(!gameOver)document.getElementById("status").textContent=thinking?"Computer is thinking…":white?"Your turn — make a move.":"Computer to move.";
}
function evaluate(){
  let score=0;const b=game.board();
  for(let r=0;r<8;r++)for(let c=0;c<8;c++){const p=b[r][c];if(!p)continue;let v=values[p.type];const center=3.5-Math.abs(3.5-c)+3.5-Math.abs(3.5-r);v+=center*3;score+=p.color==="b"?v:-v;}
  return score;
}
function chooseComputerMove(){
  const moves=game.moves({verbose:true});if(!moves.length)return null;
  const strength=Number(level.value),difficulty=(strength-100)/3100;
  const randomChance=Math.max(.02,.88-difficulty*.86);
  if(Math.random()<randomChance)return moves[Math.floor(Math.random()*moves.length)];
  let best=null,bestScore=-Infinity;
  for(const move of moves){
    game.move(move);let score=evaluate();
    const replies=game.moves({verbose:true});
    if(replies.length){let worst=Infinity;for(const reply of replies){game.move(reply);worst=Math.min(worst,evaluate());game.undo();}score=worst;}
    game.undo();score+=Math.random()*(1+(1-difficulty)*35);
    if(score>bestScore){bestScore=score;best=move;}
  }
  return best;
}
function computerMove(){
  if(gameOver||game.turn()!=="b")return;
  thinking=true;updateTurn();
  botTimer=setTimeout(()=>{
    const move=chooseComputerMove();
    if(move){const result=game.move(move);lastMove={from:result.from,to:result.to};}
    thinking=false;selected=null;targets=[];render();checkGame();
  },350);
}
function checkGame(){
  if(!game.game_over())return;
  gameOver=true;let message="Game drawn.";
  if(game.in_checkmate()){
    if(game.turn()==="b"){message="Checkmate! You win!";stats.wins++;stats.rating=Math.min(3200,stats.rating+12);}
    else message="Checkmate! Computer wins.";
  }else if(game.in_stalemate())message="Draw — stalemate.";
  else if(game.in_threefold_repetition())message="Draw — repetition.";
  else if(game.insufficient_material())message="Draw — insufficient material.";
  stats.games++;saveStats();document.getElementById("status").textContent=message;updateTurn();toast(message);
}
function newGame(){
  clearTimeout(botTimer);game.reset();selected=null;targets=[];lastMove=null;flipped=false;thinking=false;gameOver=false;render();document.getElementById("status").textContent="New game — you play White.";
}
document.getElementById("new-game").onclick=newGame;
document.getElementById("undo").onclick=()=>{
  if(thinking||!game.history().length)return;
  game.undo();if(game.turn()==="b"&&game.history().length)game.undo();
  const h=game.history({verbose:true});lastMove=h.length?{from:h[h.length-1].from,to:h[h.length-1].to}:null;
  selected=null;targets=[];gameOver=false;render();
};
document.getElementById("flip").onclick=()=>{flipped=!flipped;render();};
document.getElementById("resign").onclick=()=>{
  if(gameOver||!game.history().length)return;gameOver=true;stats.games++;saveStats();
  document.getElementById("status").textContent="You resigned. Start a new game.";updateTurn();
};
level.oninput=()=>{document.getElementById("level-value").textContent=level.value;document.getElementById("bot-elo").textContent=level.value+" ELO";};

const modal=document.getElementById("auth-modal"),authMessage=document.getElementById("auth-message");
const emailSubmit=document.getElementById("email-submit"),authToggle=document.getElementById("auth-toggle");
function openAuth(){modal.classList.remove("hidden");authMessage.textContent=supabaseReady?"Sign in or create your player account.":"Add your Supabase URL and publishable key in script.js to enable online accounts.";}
function closeAuth(){modal.classList.add("hidden");}
document.getElementById("login-open").onclick=openAuth;
document.getElementById("login-close").onclick=closeAuth;
document.getElementById("modal-backdrop").onclick=closeAuth;
authToggle.onclick=()=>{
  isLogin=!isLogin;document.getElementById("auth-title").textContent=isLogin?"Welcome back":"Join the arena";
  document.getElementById("name-label").classList.toggle("hidden",isLogin);
  document.getElementById("display-name").classList.toggle("hidden",isLogin);
  emailSubmit.textContent=isLogin?"Sign in":"Create account";
  authToggle.innerHTML=isLogin?'New to Chess Arena? <b>Create account</b>':'Already have an account? <b>Sign in</b>';
  document.getElementById("auth-password").autocomplete=isLogin?"current-password":"new-password";authMessage.textContent="";
};
emailSubmit.onclick=async()=>{
  if(!supabaseReady){authMessage.textContent="Supabase is not configured yet. Add your Project URL and Publishable Key in script.js.";return;}
  const name=document.getElementById("display-name").value.trim(),email=document.getElementById("auth-email").value.trim(),password=document.getElementById("auth-password").value;
  if(!email||!password||(!isLogin&&!name)){authMessage.textContent="Please complete the required fields.";return;}
  if(password.length<6){authMessage.textContent="Password must be at least 6 characters.";return;}
  emailSubmit.disabled=true;authMessage.textContent="Connecting securely…";
  try{
    if(isLogin){const {error}=await supabaseClient.auth.signInWithPassword({email,password});if(error)throw error;}
    else{const {data,error}=await supabaseClient.auth.signUp({email,password,options:{data:{display_name:name}}});if(error)throw error;if(!data.session){authMessage.textContent="Account created. Check your email to confirm, then sign in.";return;}}
    authMessage.textContent="Signed in successfully.";closeAuth();
  }catch(error){authMessage.textContent=error.message;}
  finally{emailSubmit.disabled=false;}
};
document.getElementById("google-login").onclick=async()=>{
  if(!supabaseReady){authMessage.textContent="Configure Supabase URL and Publishable Key first.";return;}
  try{const {error}=await supabaseClient.auth.signInWithOAuth({provider:"google",options:{redirectTo:window.location.origin}});if(error)throw error;}
  catch(error){authMessage.textContent=error.message;}
};
document.getElementById("guest-login").onclick=()=>{
  const name=document.getElementById("display-name").value.trim();stats.name=name||"Guest";saveStats();closeAuth();document.getElementById("login-open").textContent="Guest profile";
};
if(supabaseReady){
  supabaseClient.auth.getSession().then(({data})=>{if(data.session)applyUser(data.session.user);});
  supabaseClient.auth.onAuthStateChange((_event,session)=>{if(session?.user)applyUser(session.user);});
}
function applyUser(user){
  stats.name=user.user_metadata?.display_name||user.email?.split("@")[0]||"Player";saveStats();
  document.getElementById("login-open").textContent="Account";closeAuth();toast("Welcome to Chess Arena, "+stats.name+"!");
}
updateStats();render();