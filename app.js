/* SyncStudy client: YouTube IFrame API + direct video files (ad-free) + Supabase Realtime authoritative room state. */
const $ = (s) => document.querySelector(s);
const cfg = window.SYNCSTUDY_CONFIG || {};
const basePath = location.hostname.endsWith('github.io') ? '/padhle-' : '';
const speedOptions = [.25,.5,.75,1,1.25,1.5,1.75,2,2.25,2.5,2.75,3];
const uid = sessionStorage.syncstudy_uid || (sessionStorage.syncstudy_uid = crypto.randomUUID());
const app = { roomId:null, name:'', sb:null, channel:null, player:null, mode:'youtube', ready:false, fileReady:true, applying:false, state:null, lastEvent:null, demo:false, timer:null, notesTimer:null, suppressUntil:0 };

function toast(message){const t=$('#toast');t.textContent=message;t.classList.add('show');clearTimeout(t._h);t._h=setTimeout(()=>t.classList.remove('show'),2600)}
function code(){return Math.random().toString(36).slice(2,8).toUpperCase()}
function isFileSource(id){return typeof id==='string'&&id.startsWith('file:')}
function fileUrl(id){return id.slice(5)}
function validFileSource(id){
  if(!isFileSource(id))return false;
  try{return ['https:','http:'].includes(new URL(fileUrl(id)).protocol)}catch{return false}
}
function isDriveSource(id){return typeof id==='string'&&id.startsWith('drive:')}
function driveFileId(id){return id.slice(6)}
function validDriveSource(id){return isDriveSource(id)&&/^[\w-]{10,80}$/.test(driveFileId(id))}
function videoId(value){
  try{
    const u=new URL(value);
    if(u.hostname.includes('youtu.be'))return u.pathname.slice(1).split('/')[0];
    if(u.hostname.includes('youtube.com'))return u.searchParams.get('v')||u.pathname.split('/').filter(Boolean).pop();
    if(u.protocol==='http:'||u.protocol==='https:')return 'file:'+value;
  }catch{}
  return /^[\w-]{11}$/.test(value)?value:null;
}
function playerReady(){if(app.state&&isDriveSource(app.state.video_id))return true;return app.state&&isFileSource(app.state.video_id)?app.fileReady:app.ready}
function pGetCurrentTime(){if(app.mode==='drive')return 0;return app.mode==='file'?(app.videoEl.currentTime||0):(app.player?.getCurrentTime()||0)}
function pGetDuration(){if(app.mode==='drive')return 0;return app.mode==='file'?(app.videoEl.duration||0):(app.player?.getDuration()||0)}
function pSeekTo(t){if(app.mode==='drive')return;if(app.mode==='file'){app.videoEl.currentTime=Math.max(0,t)}else{app.player.seekTo(t,true)}}
function pPlay(){if(app.mode==='drive')return;app.mode==='file'?app.videoEl.play().catch(()=>{}):app.player.playVideo()}
function pPause(){if(app.mode==='drive')return;app.mode==='file'?app.videoEl.pause():app.player.pauseVideo()}
function pIsPlaying(){if(app.mode==='drive')return false;return app.mode==='file'?(!app.videoEl.paused&&!app.videoEl.ended):app.player?.getPlayerState()===1}
function pSetRate(r){if(app.mode==='drive')return;app.mode==='file'?(app.videoEl.playbackRate=r):app.player.setPlaybackRate(r)}
function pSetVolume(v){if(app.mode==='drive')return;app.mode==='file'?(app.videoEl.volume=Math.max(0,Math.min(1,v/100))):app.player?.setVolume(v)}
function pAvailableRates(){return app.mode==='drive'?[1]:(app.mode==='file'?speedOptions:(app.player?.getAvailablePlaybackRates?.()||[1]))}
function loadVideo(s){
  const id=s.video_id;
  if(isDriveSource(id)){
    app.mode='drive';$('#player')?.classList.add('hidden');$('#file-player').classList.add('hidden');$('#drive-player').classList.remove('hidden');
    $('.controls')?.classList.add('disabled');$('#quality').innerHTML='<option value="default">Auto</option>';$('#quality').disabled=true;
    const fid=driveFileId(id);
    if(app.loadedDrive!==fid){app.loadedDrive=fid;$('#drive-player').src=`https://drive.google.com/file/d/${fid}/preview`}
    $('#video-title').textContent='Shared movie (ad-free)';
  }else if(isFileSource(id)){
    app.mode='file';$('#player')?.classList.add('hidden');$('#drive-player')?.classList.add('hidden');$('#file-player').classList.remove('hidden');
    $('.controls')?.classList.remove('disabled');$('#quality').innerHTML='<option value="default">Auto</option>';$('#quality').disabled=true;
    const url=fileUrl(id);
    if(app.videoEl.dataset.src!==url){app.videoEl.dataset.src=url;app.videoEl.src=url;app.videoEl.load();app.videoEl.currentTime=currentProjected(s)}
    const name=decodeURIComponent(url.split('/').pop()||'Shared video').split('?')[0];
    $('#video-title').textContent=name||'Shared video (ad-free)';
  }else{
    app.mode='youtube';$('#file-player').classList.add('hidden');$('#drive-player')?.classList.add('hidden');$('#player')?.classList.remove('hidden');
    $('.controls')?.classList.remove('disabled');$('#quality').disabled=false;
    if(!app.player)return;
    if(app.loadedVideo!==id){
      app.loadedVideo=id;app.qualityInitialized=false;
      const video={videoId:id,startSeconds:currentProjected(s)};
      if(s.is_playing)app.player.loadVideoById(video);else app.player.cueVideoById(video);
    }
  }
}
function fmt(n){n=Math.max(0,Math.floor(n||0));return `${Math.floor(n/60)}:${String(n%60).padStart(2,'0')}`}
function currentProjected(s){if(!s)return 0;return s.is_playing?s.current_time+Math.max(0,(Date.now()-new Date(s.last_updated_at).getTime())/1000)*s.playback_speed:s.current_time}
function color(name){return ['#7767ff','#31b7ae','#e76f9c','#e39a45','#4b94e8'][[...name].reduce((a,c)=>a+c.charCodeAt(0),0)%5]}
const qualityLabels={small:'240p',medium:'360p',large:'480p',hd720:'720p',hd1080:'1080p',highres:'High-res'};
function refreshQualityOptions(){
  if(!app.ready||app.mode!=='youtube')return;const select=$('#quality'),current=select.value;
  const levels=app.player.getAvailableQualityLevels?.()||[];
  const options=['medium',...levels.filter(q=>['small','large'].includes(q))];
  select.innerHTML='<option value="default">Auto</option>'+options.map(q=>`<option value="${q}">${qualityLabels[q]}${q==='medium'&&!levels.includes(q)?' (requested)':''}</option>`).join('');
  const wanted=app.preferredQuality||([ ...select.options].some(o=>o.value===current&&current!=='default')?current:'medium');
  select.value=[...select.options].some(o=>o.value===wanted)?wanted:'medium';
  if(!app.qualityInitialized){app.preferredQuality='medium';app.player.setPlaybackQuality?.('medium');setTimeout(()=>app.player.setPlaybackQuality?.('medium'),400);app.qualityInitialized=true}
}

speedOptions.forEach(v=>$('#speed').add(new Option(`${v}x`,v)));
$('#display-name').value=localStorage.syncstudy_name||'';
$('#join-toggle').onclick=()=>$('#join-row').classList.toggle('hidden');
$('#create-room').onclick=()=>{
  const custom=$('#custom-room-code').value.trim().toUpperCase();
  enter(custom||code(),true);
};
$('#custom-room-code').addEventListener('keydown',e=>{
  if(e.key==='Enter')$('#create-room').click();
});
$('#join-room').onclick=()=>enter($('#room-code').value.trim().toUpperCase(),false);
$('#display-name').addEventListener('keydown',e=>{if(e.key==='Enter')$(pathRoom?'#join-room':'#create-room').click()});
const pathRoom=new URLSearchParams(location.search).get('room')||location.pathname.match(/\/room\/([\w-]+)/)?.[1];if(pathRoom){$('#room-code').value=pathRoom.toUpperCase();$('#join-row').classList.remove('hidden')}

async function enter(roomId,isCreator=false){
  const name=$('#display-name').value.trim();if(!name)return toast('Add your display name first');if(!/^[A-Z0-9-]{4,16}$/.test(roomId))return toast('Enter a valid room code');
  app.name=name.slice(0,32);app.roomId=roomId;
  app.autoReclaimed=false;
  if((!cfg.supabaseUrl||!cfg.supabaseAnonKey||!window.supabase)&&!isCreator&&localStorage.getItem(`syncstudy_created:${roomId}`)==='1'){isCreator=true;app.autoReclaimed=true} // this device originally created this P2P room — try to reclaim host on rejoin, but fall back to joining normally if someone else already holds it (see startPeerHost error handling)
  app.isCreator=isCreator;localStorage.syncstudy_name=app.name;history.pushState({},'',basePath?`${basePath}/?room=${roomId}`:`/room/${roomId}`);
  if(app.name.trim().toUpperCase()==='ANSHU')app.roomHostName=app.name; // "host" = whoever is named Anshu, not whoever technically created the room
  $('#landing').classList.add('hidden');$('#room').classList.remove('hidden');$('#room-id').textContent=roomId;
  if(cfg.supabaseUrl&&cfg.supabaseAnonKey&&window.supabase){
    app.sb=window.supabase.createClient(cfg.supabaseUrl,cfg.supabaseAnonKey,{auth:{persistSession:false}});await connectSupabase();
  }else{connectPeerRoom(isCreator)}
}

function updateHostNameFromPeople(people){const host=people.find(p=>(p.name||'').trim().toUpperCase()==='ANSHU');app.roomHostName=host?host.name:(app.name.trim().toUpperCase()==='ANSHU'?app.name:null)}

async function connectSupabase(){
  const expires=new Date(Date.now()+(cfg.roomExpiryHours||24)*3600000).toISOString();
  const {data,error}=await app.sb.rpc('join_room',{p_room_id:app.roomId,p_expires_at:expires});
  if(error){toast('Could not connect to room');console.error(error);setConnection(false);return}
  app.state=data;applyState(data,true);
  app.channel=app.sb.channel(`room:${app.roomId}`,{config:{presence:{key:uid},broadcast:{self:false}}});
  app.channel.on('presence',{event:'sync'},renderPresence)
    .on('broadcast',{event:'state'},({payload})=>receiveState(payload))
    .on('broadcast',{event:'chat'},({payload})=>renderMessage(payload))
    .on('broadcast',{event:'bookmark'},()=>loadBookmarks())
    .on('postgres_changes',{event:'UPDATE',schema:'public',table:'rooms',filter:`id=eq.${app.roomId}`},p=>receiveState(p.new))
    .subscribe(async status=>{if(status==='SUBSCRIBED'){setConnection(true);await app.channel.track({name:app.name,user_id:uid,online_at:new Date().toISOString(),isHost:app.isCreator});loadMessages();loadBookmarks();trackParticipant()}else if(status==='CHANNEL_ERROR'||status==='TIMED_OUT')setConnection(false)});
  clearInterval(app.participantHeartbeat);
  app.participantHeartbeat=setInterval(trackParticipant,20000);
}
function trackParticipant(){
  if(!app.sb||!app.roomId)return;
  app.sb.from('participants').upsert({room_id:app.roomId,user_id:uid,name:app.name,last_seen_at:new Date().toISOString()},{onConflict:'room_id,user_id'}).then(({error})=>{if(error)console.error(error)});
}
function videoLabel(id){
  if(!id)return null;
  if(isDriveSource(id))return 'Shared movie (Drive)';
  if(isFileSource(id)){try{return decodeURIComponent(fileUrl(id).split('/').pop()||'').split('?')[0]||'Shared video file'}catch{return 'Shared video file'}}
  return `YouTube: ${id}`;
}
function logWatchHistory(videoId_){
  if(!app.sb||!app.roomId||!videoId_)return;
  app.sb.from('watch_history').insert({room_id:app.roomId,video_id:videoId_,video_title:videoLabel(videoId_),started_by:app.name}).then(({error})=>{if(error)console.error(error)});
}

function roomPeerId(){return `syncstudy-${app.roomId.toLowerCase().replace(/[^a-z0-9-]/g,'')}`}
function peerOptions(){return{config:{iceServers:[{urls:'stun:stun.l.google.com:19302'},{urls:'stun:openrelay.metered.ca:80'},{urls:'turn:openrelay.metered.ca:80',username:'openrelayproject',credential:'openrelayproject'},{urls:'turn:openrelay.metered.ca:443',username:'openrelayproject',credential:'openrelayproject'},{urls:'turns:openrelay.metered.ca:443?transport=tcp',username:'openrelayproject',credential:'openrelayproject'}]}}}
const SPECIAL_ROOMS={DOOMSDAY:'drive:1HNrbsnu6E1czTeXfxgm4FoKVh9lCpsmh'};
function connectPeerRoom(isCreator){
  app.demo=true;app.people=new Map([[uid,{name:app.name,user_id:uid,isHost:isCreator}]]);app.connections=new Map();
  app.state=JSON.parse(localStorage.getItem(`syncstudy_state:${app.roomId}`)||'null')||baseState();
  const presetVideo=SPECIAL_ROOMS[app.roomId.toUpperCase()];
  if(presetVideo&&!app.state.video_id){app.state.video_id=presetVideo;app.state.is_playing=true;localStorage.setItem(`syncstudy_state:${app.roomId}`,JSON.stringify(app.state))}
  applyState(app.state,true);renderDemoPeople();
  if(!window.Peer){setConnection(false,'P2P unavailable');return toast('Realtime service could not load')}
  if(isCreator)startPeerHost();else startPeerClient();
}
function startPeerHost(){
  localStorage.setItem(`syncstudy_created:${app.roomId}`,'1');
  setConnection(false,'Opening room');app.isHost=true;app.peer=new Peer(roomPeerId(),peerOptions());
  app.peer.on('open',()=>{app.becomingHost=false;app.promotionAttempts=0;app.hostOpenAttempts=0;setConnection(true,'Live P2P')});
  app.peer.on('connection',acceptPeerConnection);
  app.peer.on('error',e=>{
    if(e.type!=='unavailable-id'){
      // Transient signaling hiccups (flaky mobile data, a broker reconnect, etc.) shouldn't
      // permanently kill the room — retry a few times before actually giving up.
      app.hostOpenAttempts=(app.hostOpenAttempts||0)+1;
      if(app.hostOpenAttempts<=5){
        setConnection(false,'Retrying connection');
        if(!app.peer.destroyed)app.peer.destroy();
        setTimeout(()=>{if(!app.leavingIntentionally)startPeerHost()},2000);
        return;
      }
      setConnection(false,'P2P error');
      toast('Could not open the realtime room');
      return;
    }
    app.hostOpenAttempts=0;
    app.peer.destroy();
    if(app.autoReclaimed){
      // someone else is already legitimately hosting this room right now — just join them as a normal participant instead of failing
      startPeerClient();
      return;
    }
    app.roomId=null;
    $('#room').classList.add('hidden');
    $('#landing').classList.remove('hidden');
    history.replaceState({},'',basePath+'/');
    $('#custom-room-code').focus();
    toast('That room code is in use. Choose a different one.');
  });
}
function startPeerClient(){
  setConnection(false,'Joining room');app.isHost=false;app.joinAttempts=0;app.becomingHost=false;
  // Before this tab has ever successfully connected to anyone, only wait briefly for an existing
  // host before assuming nobody's there yet and becoming the host ourselves. Once we HAVE been
  // connected before (e.g. the host briefly went offline), be much more patient (5 min) instead of
  // risking two hosts fighting over a session already in progress.
  app.joinDeadline=Date.now()+(app.hasEverConnected?5*60*1000:20000);
  app.peer=new Peer(undefined,peerOptions());
  app.peer.on('open',()=>{app.clientOpenAttempts=0;connectToHost()});
  app.peer.on('error',e=>{
    if(e.type!=='peer-unavailable'){
      // A signaling-level error (not "no such host") — most likely a flaky mobile connection.
      // Retry opening a fresh peer a few times instead of leaving the user stuck forever.
      app.clientOpenAttempts=(app.clientOpenAttempts||0)+1;
      if(app.clientOpenAttempts<=5 && Date.now()<app.joinDeadline+5*60*1000){
        setConnection(false,'Retrying connection');
        if(!app.peer.destroyed)app.peer.destroy();
        setTimeout(()=>{if(!app.leavingIntentionally)startPeerClient()},2000);
        return;
      }
      setConnection(false,'P2P error');
      return;
    }
    if(Date.now()<app.joinDeadline){setConnection(false,'Retrying connection');return}
    if(!app.hasEverConnected){becomeHostInstead();return}
    setConnection(false,'Room unavailable');
    toast('Room owner is offline or the room code is incorrect');
  });
}
function becomeHostInstead(){
  if(app.becomingHost)return;
  app.promotionAttempts=(app.promotionAttempts||0)+1;
  if(app.promotionAttempts>3){setConnection(false,'Room unavailable');toast('Could not connect to this room — please try again');return}
  app.becomingHost=true;app.autoReclaimed=true; // if someone else grabs the host slot in the meantime, fall back to joining them instead of erroring out
  if(app.peer&&!app.peer.destroyed)app.peer.destroy();
  startPeerHost();
}
function connectToHost(){
  if(app.hostConnection?.open || app.peer.destroyed || app.peer.disconnected)return;
  app.hostConnection?.close();
  app.joinAttempts++;const conn=app.peer.connect(roomPeerId(),{reliable:true});app.hostConnection=conn;wirePeerConnection(conn,false);
  setTimeout(()=>{
    if(conn!==app.hostConnection || conn.open)return;
    if(Date.now()<app.joinDeadline){connectToHost();return}
    if(!app.hasEverConnected){becomeHostInstead();return}
    setConnection(false,'Room unavailable');
  },8000);
}
function publishPresence(){
  broadcastPeer({type:'presence',people:[...app.people.values()]});
  renderDemoPeople();
}
function removeGuest(conn){
  if(app.connections.get(conn.peer)!==conn)return;
  app.connections.delete(conn.peer);
  if(conn.personId && ![...app.connections.values()].some(other=>other.personId===conn.personId))app.people.delete(conn.personId);
  publishPresence();
}
function acceptPeerConnection(conn){
  const previous=app.connections.get(conn.peer);
  if(previous){removeGuest(previous);previous.close()}
  conn.lastSeen=Date.now();
  app.connections.set(conn.peer,conn);
  wirePeerConnection(conn,true);
}
setInterval(()=>{
  // Mobile browsers often silently drop the signaling socket (flaky data, OS throttling a
  // backgrounded tab) without ever firing an 'online' or 'visibilitychange' event, so relying on
  // those alone left people stuck on "Retrying connection" forever. Poll for that here too.
  if(app.demo && app.peer && !app.peer.destroyed && app.peer.disconnected && !app.leavingIntentionally)resumeP2PConnection();
  if(!app.isHost && app.hostConnection?.open && Date.now()-app.hostConnection.lastSeen>45000){
    app.hostConnection.close();
    return;
  }
  if(!app.isHost || !app.connections)return;
  for(const conn of app.connections.values()){
    if(Date.now()-conn.lastSeen>45000){removeGuest(conn);conn.close()}
    else if(conn.open)conn.send({type:'ping', state:app.state});
  }
},10000);
function wirePeerConnection(conn,hostSide){
  conn.lastSeen=Date.now();
  conn.on('open',()=>{if(!hostSide){if(conn!==app.hostConnection)return conn.close();app.joinAttempts=0;app.hasEverConnected=true;$('#sync-health').textContent='Waiting for shared video';setConnection(true,'Live P2P');conn.send({type:'hello',person:{name:app.name,user_id:uid}})}else{conn.send({type:'state',data:app.state});conn.send({type:'presence',people:[...app.people.values()]})}});
  conn.on('data',m=>handlePeerMessage(m,conn,hostSide));
  conn.on('close',()=>{if(hostSide){removeGuest(conn)}else if(conn===app.hostConnection){app.people=new Map([[uid,{name:app.name,user_id:uid}]]);renderDemoPeople();setConnection(false,'Reconnecting');setTimeout(()=>{if(conn===app.hostConnection&&Date.now()<app.joinDeadline)connectToHost()},2000)}});
}
function broadcastPeer(message,except=null){if(!app.isHost)return;app.connections.forEach(c=>{if(c!==except&&c.open)c.send(message)})}
function handlePeerMessage(m,conn,hostSide){
  if(!m||!m.type)return;
  if(hostSide){
    if(app.connections.get(conn.peer)!==conn)return;
    conn.lastSeen=Date.now();
    if(m.type==='pong')return;
  }else{
    if(conn!==app.hostConnection)return;
    conn.lastSeen=Date.now();
    if(m.type==='host-left'){conn.close();return}
    if(m.type==='ping'){
      conn.send({type:'pong'});
      if(app.state?.video_id && m.state?.event_id===app.state.event_id)return;
      m={type:'state',data:m.state};
    }
  }
  if(hostSide&&m.type==='leave'){removeGuest(conn);conn.close();return}
  if(hostSide&&m.type==='hello'&&(typeof m.person?.name!=='string'||!m.person.name.trim()||typeof m.person.user_id!=='string'))return;
  if(hostSide&&!conn.personId&&m.type!=='hello')return;
  if(hostSide&&m.type==='presence')return;
  if(m.type==='chat'&&(typeof m.data?.sender_name!=='string'||typeof m.data.message!=='string'||m.data.message.length>400||!/^[a-f0-9-]{36}$/i.test(m.data.id)))return;
  if(m.type==='state'&&(m.data?.id!==app.roomId||typeof m.data.notes!=='string'||!Number.isFinite(m.data.current_time)||!speedOptions.includes(m.data.playback_speed)||!(m.data.video_id===null||validFileSource(m.data.video_id)||validDriveSource(m.data.video_id)||/^[\w-]{11}$/.test(m.data.video_id))))return;
  if(hostSide&&m.type==='hello'){
    if(conn.personId || m.person.user_id===uid)return;
    conn.personId=m.person.user_id;
    app.people.set(conn.personId,m.person);
    for(const other of app.connections.values()){
      if(other!==conn && other.personId===conn.personId){removeGuest(other);other.close()}
    }
    publishPresence();
    conn.send({type:'state',data:app.state});
    return;
  }
  if(hostSide&&m.type==='state'){app.state=m.data;localStorage.setItem(`syncstudy_state:${app.roomId}`,JSON.stringify(m.data));applyState(m.data,true);broadcastPeer(m,conn);return}
  if(hostSide&&m.type==='chat'){renderMessage(m.data);broadcastPeer(m,conn);return}
  if(m.type==='state')(app.state=m.data,applyState(m.data,true));if(m.type==='chat')renderMessage(m.data);if(m.type==='presence'){app.people=new Map(m.people.map(p=>[p.user_id,p]));renderDemoPeople()}
}
function baseState(){return{id:app.roomId,video_id:null,current_time:0,playback_speed:1,is_playing:false,last_action:'join',last_updated_at:new Date().toISOString(),last_actor_id:uid,event_id:crypto.randomUUID(),notes:'',timer_end_at:null,timer_duration:1500}}
function renderDemoPeople(){const all=[...app.people.values()];updateHostNameFromPeople(all);renderPeople(all)}
function setConnection(ok,label){$('#connection').className=`status ${ok?'connected':'offline'}`;$('#connection').innerHTML=`<i></i> ${label||(ok?'Live sync':'Offline')}`}

function renderPresence(){const all=Object.values(app.channel.presenceState()).flat();updateHostNameFromPeople(all);renderPeople(all)}
function renderPeople(people){$('#participant-count').textContent=people.length;$('#participants-list').innerHTML=people.map(p=>`<div class="participant"><span class="avatar" style="background:${color(p.name)}33;color:${color(p.name)}">${escapeHtml(p.name[0].toUpperCase())}</span><div><div class="participant-name">${escapeHtml(p.name)}${p.user_id===uid?' (you)':''}</div><div class="participant-state">Studying now</div></div><i class="online"></i></div>`).join('')}
function escapeHtml(v){const d=document.createElement('div');d.textContent=v;return d.innerHTML}

async function updateState(patch,action){
  const previousVideo=app.state?.video_id;
  const next={...(app.state||baseState()),current_time:currentProjected(app.state),...patch,last_action:action,last_actor_id:uid,last_updated_at:new Date().toISOString(),event_id:crypto.randomUUID()};
  app.state=next;app.lastEvent=next.event_id;
  if(app.demo){localStorage.setItem(`syncstudy_state:${app.roomId}`,JSON.stringify(next));if(app.isHost)broadcastPeer({type:'state',data:next});else if(app.hostConnection?.open)app.hostConnection.send({type:'state',data:next});applyState(next,false);return}
  const {data,error}=await app.sb.rpc('update_room_state',{p_room_id:app.roomId,p_event_id:next.event_id,p_actor_id:uid,p_video_id:next.video_id,p_current_time:next.current_time,p_playback_speed:next.playback_speed,p_is_playing:next.is_playing,p_last_action:action,p_notes:next.notes,p_timer_end_at:next.timer_end_at,p_timer_duration:next.timer_duration});
  if(error)return toast('Sync update failed');app.state=data;app.channel.send({type:'broadcast',event:'state',payload:data});applyState(data,false);
  if(data.video_id && data.video_id!==previousVideo)logWatchHistory(data.video_id);
}
function receiveState(s){if(!s||s.event_id===app.lastEvent)return;if(app.state&&new Date(s.last_updated_at)<new Date(app.state.last_updated_at))return;app.state=s;applyState(s,true)}
function applyState(s,remote){
  if(!s)return;app.applying=true;$('#speed').value=s.playback_speed;$('#notes').value=s.notes||'';renderTimer();
  if(isDriveSource(s.video_id)){
    $('#player-empty').classList.add('hidden');
    loadVideo(s);
    $('#play').textContent=s.is_playing?'❚❚':'▶';
    $('#sync-health').textContent='◎ Loaded — each viewer controls their own playback';
    app.applying=false;
    return;
  }
  if(!s.video_id || (!isFileSource(s.video_id)&&!app.ready)){
    $('#sync-health').textContent=s.video_id?'Waiting for YouTube…':'Waiting for shared video';
    app.applying=false;
    return;
  }
  if(s.video_id&&(isFileSource(s.video_id)?app.fileReady:app.ready)){
    $('#player-empty').classList.add('hidden');
    loadVideo(s);
    if(app.mode==='youtube'&&!app.player){app.applying=false;return}
      if(!pGetDuration()){
        app.pendingPlayback=true;
        $('#sync-health').textContent='Loading player…';
        app.applying=false;
        return;
      }
      app.pendingPlayback=false;
      pSetRate(s.playback_speed);
      if(remote&&Math.abs(pGetCurrentTime()-currentProjected(s))>1.5)pSeekTo(currentProjected(s));
    if(s.is_playing&&!pIsPlaying())pPlay();if(!s.is_playing&&pIsPlaying())pPause();
    if(app.mode==='youtube'){const title=app.player.getVideoData?.()?.title;if(title)$('#video-title').textContent=title}
  }
  $('#play').textContent=s.is_playing?'❚❚':'▶';$('#sync-health').textContent=remote?'◎ Synced':'◎ Updated';setTimeout(()=>app.applying=false,350);
}

window.onYouTubeIframeAPIReady=()=>{app.player=new YT.Player('player',{height:'100%',width:'100%',playerVars:{controls:0,rel:0,modestbranding:1,playsinline:1,origin:location.origin},events:{onReady:e=>{app.ready=true;e.target.setVolume(+$('#volume').value);if(app.state)applyState(app.state,true)},onStateChange:onPlayerState,onPlaybackRateChange:onRateChange,onPlaybackQualityChange:()=>{},onAutoplayBlocked:()=>{app.autoplayBlocked=true;$('#sync-health').textContent='Tap Play to sync'},onError:onPlayerError}})};
function onPlayerState(e){if(e.data===YT.PlayerState.CUED||e.data===YT.PlayerState.PLAYING)refreshQualityOptions();if(app.pendingPlayback||app.applying||Date.now()<app.suppressUntil)return;if(e.data===YT.PlayerState.PLAYING)updateState({current_time:app.player.getCurrentTime(),is_playing:true},'play');if(e.data===YT.PlayerState.PAUSED)updateState({current_time:app.player.getCurrentTime(),is_playing:false},'pause')}
function onRateChange(e){if(app.applying)return;updateState({current_time:app.player.getCurrentTime(),playback_speed:e.data},'speed')}
function onPlayerError(e){const msg={2:'Invalid video URL',5:'This video cannot be played in HTML5',100:'Video unavailable',101:'The owner disabled embedding',150:'The owner disabled embedding'}[e.data]||'This video cannot be played';toast(msg);$('#video-title').textContent=msg}

app.videoEl=$('#file-player');
app.videoEl.addEventListener('play',()=>{if(app.mode!=='file'||app.applying||Date.now()<app.suppressUntil)return;updateState({current_time:app.videoEl.currentTime,is_playing:true},'play')});
app.videoEl.addEventListener('pause',()=>{if(app.mode!=='file'||app.applying||Date.now()<app.suppressUntil)return;updateState({current_time:app.videoEl.currentTime,is_playing:false},'pause')});
app.videoEl.addEventListener('ratechange',()=>{if(app.mode!=='file'||app.applying)return;updateState({current_time:app.videoEl.currentTime,playback_speed:app.videoEl.playbackRate},'speed')});
app.videoEl.addEventListener('error',()=>{if(app.mode!=='file')return;toast('This video link could not be played — check the URL is a direct, public video file');$('#video-title').textContent='Playback error'});

setInterval(tick,500);setInterval(driftCheck,5000);
function tick(){if(!playerReady()||!app.state?.video_id)return;if(app.pendingPlayback&&pGetDuration())applyState(app.state,true);const now=pGetCurrentTime(),dur=pGetDuration();$('#time').textContent=`${fmt(now)} / ${fmt(dur)}`;if(!$('#seek').matches(':active'))$('#seek').value=dur?now/dur*1000:0;if(app.mode==='youtube'){const t=app.player.getVideoData?.()?.title;if(t)$('#video-title').textContent=t}}
function driftCheck(){if(!playerReady()||!pGetDuration()||app.autoplayBlocked||!app.state||!app.state.is_playing)return;const drift=Math.abs(pGetCurrentTime()-currentProjected(app.state));if(drift>1.5){app.applying=true;pSeekTo(currentProjected(app.state));setTimeout(()=>app.applying=false,350);$('#sync-health').textContent='◎ Drift corrected'}}

$('#play').onclick=()=>{if(!playerReady()||!app.state?.video_id)return toast('Load a video first');if(app.autoplayBlocked){app.autoplayBlocked=false;pSeekTo(currentProjected(app.state));pPlay();return}pIsPlaying()?pPause():pPlay()};
$('#rewind').onclick=()=>seekBy(-10);$('#forward').onclick=()=>seekBy(10);function seekBy(n){if(!playerReady())return;const t=Math.max(0,pGetCurrentTime()+n);app.suppressUntil=Date.now()+500;pSeekTo(t);updateState({current_time:t},'seek')}
document.addEventListener('keydown',e=>{
  const tag=(document.activeElement?.tagName||'').toLowerCase();
  if(tag==='input'||tag==='textarea'||document.activeElement?.isContentEditable)return; // don't hijack typing in chat/notes/room-code fields
  if($('#room')?.classList.contains('hidden'))return; // only act while actually in a room
  if(!playerReady()||!app.state?.video_id)return;
  if(e.code==='Space'){e.preventDefault();$('#play').click();}
  else if(e.code==='ArrowLeft'){e.preventDefault();seekBy(-10);}
  else if(e.code==='ArrowRight'){e.preventDefault();seekBy(10);}
  else if(e.code==='ArrowUp'){e.preventDefault();pSetVolume(Math.min(100,(app.mode==='file'?app.videoEl.volume*100:(app.player?.getVolume?.()||50))+10));}
  else if(e.code==='ArrowDown'){e.preventDefault();pSetVolume(Math.max(0,(app.mode==='file'?app.videoEl.volume*100:(app.player?.getVolume?.()||50))-10));}
});
$('#seek').onchange=e=>{if(!playerReady())return;const t=(+e.target.value/1000)*(pGetDuration()||0);app.suppressUntil=Date.now()+500;pSeekTo(t);updateState({current_time:t},'seek')};
$('#speed').onchange=e=>{if(!playerReady())return;const wanted=+e.target.value,rates=pAvailableRates();const nearest=rates.reduce((a,b)=>Math.abs(b-wanted)<Math.abs(a-wanted)?b:a,rates[0]);if(nearest!==wanted)toast(`${wanted}x is not supported for this video; using ${nearest}x`);pSetRate(nearest);updateState({current_time:pGetCurrentTime(),playback_speed:nearest},'speed')};
$('#quality').onchange=e=>{if(!app.ready||app.mode!=='youtube')return;const wanted=e.target.value;app.preferredQuality=wanted;app.player.setPlaybackQuality?.(wanted);setTimeout(()=>{const actual=app.player.getPlaybackQuality?.()||'default';if(actual!=='default')e.target.value=actual},500)};
$('#volume').oninput=e=>pSetVolume(+e.target.value);$('#fullscreen').onclick=()=>$('.video-frame').requestFullscreen?.();
$('#landscape').onclick=async()=>{try{await $('.video-frame').requestFullscreen?.();await screen.orientation?.lock?.('landscape');toast('Landscape mode enabled')}catch{toast('Rotate your phone to landscape; orientation lock is not supported here')}};
$('#load-video').onclick=()=>{const id=videoId($('#video-url').value.trim());if(!id)return toast('Paste a valid YouTube URL or a direct video link');updateState({video_id:id,current_time:0,is_playing:false,playback_speed:1},'video_change');$('#video-url').value=''};

async function sendChat(text){const m={id:crypto.randomUUID(),room_id:app.roomId,sender_id:uid,sender_name:app.name,message:text,created_at:new Date().toISOString()};if(app.demo){if(app.isHost)broadcastPeer({type:'chat',data:m});else if(app.hostConnection?.open)app.hostConnection.send({type:'chat',data:m})}else{await app.sb.from('messages').insert(m);app.channel.send({type:'broadcast',event:'chat',payload:m})}renderMessage(m)}
$('#chat-form').onsubmit=e=>{e.preventDefault();const i=$('#chat-input'),v=i.value.trim();if(v){sendChat(v);i.value=''}};

/* ---- Intensity: hardcoded away-reply bot, active only when the room host's display name is exactly "ANSHU" ---- */
const INTENSITY_NAME='Intensity';
const INTENSITY_FIRST_WAIT_MS=1*60*1000; // 1 minute of silence from the host, before the bot's first reply
const INTENSITY_REPLIES=[
  'Boss is a bit busy right now — I\'ll let him know you messaged.',
  'वो अभी किसी काम में लगे हैं, थोड़ी देर में देख लेंगे।',
  'Boss might be full-screen somewhere, didn\'t notice the message yet — I\'ll flag it.',
  'Give him a few minutes, he\'s probably in the middle of something.',
  'He\'s around, just caught up with something — I\'ll tell him you\'re waiting.',
  'शायद स्क्रीन पर busy हैं अभी, मैं बता देती हूँ उन्हें।',
  'Boss hasn\'t seen this yet, I\'ll make sure it reaches him.',
  'He\'s working on something right now, I\'ll pass this along.',
  'Thoda busy lag rahe hain abhi, but I\'ll let him know.',
  'Noted — I\'ll tell boss you\'re looking for him.',
  'Boss abhi kisi kaam mein busy hain, thodi der mein reply karenge.',
  'He stepped away from the screen for a bit — I\'ll tell him you pinged.',
  'थोड़ा वेट कीजिए, बॉस अभी किसी और चीज़ में लगे हैं।',
  'Boss is tied up at the moment, I\'ll pass your message along.',
  'वो अभी available नहीं हैं, मैं बता दूंगी उन्हें।',
  'He\'s caught up with something right now, give him a bit.',
  'Boss ek kaam mein busy hain, main unhe bata deta hoon.',
  'He\'s probably deep into something — I\'ll make sure he sees this.',
  'अभी वो free नहीं हैं, थोड़ी देर बाद try कीजिए।',
  'Boss hasn\'t checked the chat yet, I\'ll let him know you\'re here.'
];
const INTENSITY_NUDGE_REPLIES=[
  'I\'ve already told him once — he\'ll get to it, just hang tight.',
  'Ek baar bata diya hai maine, thoda sabr rakhiye.',
  'Still with him on it — no need to repeat, I\'ve got it noted.',
  'I heard you the first time — let me get him, give it a moment.',
  'Already flagged it for boss, please wait a little.',
  'मैंने बता दिया है, बस थोड़ा समय दीजिए।',
  'Boss ko bata chuki hoon, thoda ruk jaiye please.',
  'No need to send it again — he\'ll see it as soon as he\'s free.',
  'एक बार में ही बता दिया था, थोड़ा patience रखिए।',
  'I\'m already on it, just give him a little more time.',
  'Maine note kar liya hai, bas thoda wait kijiye.',
  'He knows you\'re waiting — repeating it won\'t speed things up.',
  'अभी भी busy हैं वो, मैंने बता दिया है, थोड़ा सब्र रखिए।',
  'Already passed it on — no need to keep messaging.',
  'Boss tak baat pahunch gayi hai, bas thoda aur wait kijiye.',
  'I\'ve got it, no need to repeat — he\'ll reply once he\'s free.',
  'वही बात है, मैंने पहले ही बता दिया है उन्हें।',
  'Hang in there, he\'s still caught up with the same thing.',
  'Already noted once, please don\'t send it again and again.',
  'Main bata chuki hoon unhe, bas thoda intezaar kijiye.'
];
const INTENSITY_HANDOVER_REPLIES=[
  'Boss, {name} aapse baat karna chahte hain.',
  'Boss, {name} wants to talk to you.',
  'बॉस, {name} आपका wait कर रहे हैं।',
  'Boss, just letting you know — {name} was looking for you.',
  'बॉस, {name} ने आपको मैसेज किया था।'
];
const INTENSITY_DISTRACTION_REPLIES=[
  'Boss, aap distract ho rahe ho — exams aa rahe hain, focus kijiye.',
  'Boss, you\'re getting distracted — your exams are close, stay focused.',
  'थोड़ा chat kam kijiye boss, padhai pe dhyan dijiye.',
  'Boss, itni baatein theek hai, par ab focus wapas pe le aaiye.',
  'Exams approaching hain boss, chatting thodi kam kar dijiye.',
  'Boss, focus laaiye — baad mein baat kar lenge.',
  'आपका ध्यान भटक रहा है बॉस, पढ़ाई पर वापस आइए।',
  'Boss, get back to your books — the chat can wait.',
  'Thoda distract ho rahe ho boss, padhai zaroori hai abhi.',
  'Boss, exams ka time hai, thoda serious ho jaiye.',
  'इतनी बातें ठीक है बॉस, लेकिन अभी पढ़ाई ज़्यादा ज़रूरी है।',
  'Boss, stay on track — you don\'t want to lose this time.',
  'Chatting can continue later, boss — abhi focus mode on kijiye.',
  'बॉस, एग्ज़ाम नज़दीक हैं, अभी थोड़ा ध्यान लगाइए।',
  'Boss, you\'re drifting off topic — let\'s get back to studying.',
  'Thoda kam type kijiye boss, padhai pe wapas aaiye.',
  'Boss, remember why you\'re here — the books are waiting.',
  'अभी distraction छोड़िए बॉस, थोड़ी मेहनत और कर लीजिए।',
  'Boss, just a reminder — focus now, chat later.',
  'Exams ke din paas hain boss, is waqt ka sadupyog kijiye.'
];
const INTENSITY_ACK_REPLIES=[
  'Yes boss.',
  'Okay boss, no problem.',
  'Ji boss.',
  'Done, boss.',
  'Okay boss!',
  'Got it, boss.',
  'Haan boss, ho jayega.',
  'Yes boss, noted.'
];
function pickReply(pool){return pool[Math.floor(Math.random()*pool.length)]}
function botSendSystemMessage(text){
  const m={id:crypto.randomUUID(),room_id:app.roomId,sender_id:'intensity-bot',sender_name:INTENSITY_NAME,message:text,created_at:new Date().toISOString()};
  if(app.demo){if(app.isHost)broadcastPeer({type:'chat',data:m})}else{app.channel?.send({type:'broadcast',event:'chat',payload:m})}
  renderMessage(m);
}
function scheduleBotReply(){
  clearTimeout(app.botTimer);
  if(app.botHasReplied){
    // bot has already spoken once during this silence — reply to every further message instantly, no more waiting
    botSendSystemMessage(pickReply(INTENSITY_NUDGE_REPLIES));
    return;
  }
  app.botTimer=setTimeout(()=>{
    botSendSystemMessage(pickReply(INTENSITY_REPLIES));
    app.botHasReplied=true;
  },INTENSITY_FIRST_WAIT_MS);
}
function checkHostDistraction(){
  const now=Date.now();
  if(app.pauseUntil&&now<app.pauseUntil){app.hostMsgTimes=[];return} // told to wait — stay quiet
  if(app.pauseUntil&&now>=app.pauseUntil){
    // the 30-second pause just ended — nag immediately on this next message, no threshold needed
    app.pauseUntil=null;app.hostMsgTimes=[];app.lastDistractionNag=now;
    botSendSystemMessage('Boss, focus kariye ab.');
    return;
  }
  app.hostMsgTimes=(app.hostMsgTimes||[]).filter(t=>now-t<90000); // messages within the last 90 seconds
  app.hostMsgTimes.push(now);
  if(app.hostMsgTimes.length>=3&&(!app.lastDistractionNag||now-app.lastDistractionNag>60000)){
    app.lastDistractionNag=now;
    botSendSystemMessage(pickReply(INTENSITY_DISTRACTION_REPLIES));
  }
}
function handleBotWatch(m){
  if(m.sender_id==='intensity-bot')return; // ignore the bot's own messages
  if((app.roomHostName||'').trim().toUpperCase()!=='ANSHU')return; // active when the room host's display name is "anshu", case-insensitive
  if(m.sender_name===app.roomHostName){
    clearTimeout(app.botTimer);
    if(app.botHasReplied&&app.botLastWaitingUser&&app.name===app.roomHostName){
      botSendSystemMessage(pickReply(INTENSITY_HANDOVER_REPLIES).replace('{name}',app.botLastWaitingUser));
    }
    app.botHasReplied=false;app.botLastWaitingUser=null;
    if(app.name===app.roomHostName){ // only the host's own session drives these replies, so the bot doesn't post twice
      const text=m.message||'';
      if(/\bintensity\b/i.test(text)&&/\b(ruko|wait)\b/i.test(text)){
        botSendSystemMessage('Okay boss, agar koi important baat hai toh main wait kar leti hoon.');
        app.pauseUntil=Date.now()+30000;
      }else if(/\bintensity\b/i.test(text)){
        botSendSystemMessage(pickReply(INTENSITY_ACK_REPLIES));
      }
      checkHostDistraction();
    }
    return; // host replied — stand down
  }
  app.botLastWaitingUser=m.sender_name;
  if(app.name===app.roomHostName)scheduleBotReply(); // only the host's own session drives sending, so the bot doesn't post twice
}
function renderMessage(m){if(document.querySelector(`[data-message="${m.id}"]`))return;$('.welcome')?.remove();const d=document.createElement('div');d.className='message';d.dataset.message=m.id;d.innerHTML=`<div class="message-meta"><b>${escapeHtml(m.sender_name)}</b>${new Date(m.created_at).toLocaleTimeString([],{hour:'2-digit',minute:'2-digit'})}</div><p>${escapeHtml(m.message)}</p>`;$('#messages').append(d);$('#messages').scrollTop=$('#messages').scrollHeight;handleBotWatch(m)}
async function loadMessages(){const {data}=await app.sb.from('messages').select('*').eq('room_id',app.roomId).order('created_at').limit(100);data?.forEach(renderMessage)}

$('#notes').oninput=()=>{const s=$('#notes-state');s.textContent='Saving…';clearTimeout(app.notesTimer);app.notesTimer=setTimeout(()=>{updateState({notes:$('#notes').value},'notes');s.textContent='Saved'},700)};
$('#add-bookmark').onclick=async()=>{if(!app.ready||!app.state?.video_id)return toast('Load a video first');const b={id:crypto.randomUUID(),room_id:app.roomId,label:`Key moment at ${fmt(app.player.getCurrentTime())}`,video_time:app.player.getCurrentTime(),created_by_name:app.name};if(app.demo){app.bookmarks=app.bookmarks||[];app.bookmarks.push(b);renderBookmarks(app.bookmarks)}else{await app.sb.from('bookmarks').insert(b);app.channel.send({type:'broadcast',event:'bookmark',payload:{}});loadBookmarks()}};
async function loadBookmarks(){const {data}=await app.sb.from('bookmarks').select('*').eq('room_id',app.roomId).order('created_at');renderBookmarks(data||[])}
function renderBookmarks(items){$('#bookmarks').className=items.length?'':'empty-list';$('#bookmarks').innerHTML=items.length?items.map(b=>`<div class="bookmark"><span>${escapeHtml(b.label)}</span><button data-time="${b.video_time}">Sync jump · ${fmt(b.video_time)}</button></div>`).join(''):'No bookmarks yet';$('#bookmarks').querySelectorAll('button').forEach(b=>b.onclick=()=>{const t=+b.dataset.time;app.player.seekTo(t,true);updateState({current_time:t},'bookmark_seek')})}

$('#timer-toggle').onclick=()=>{const running=app.state?.timer_end_at&&new Date(app.state.timer_end_at)>new Date();updateState({timer_end_at:running?null:new Date(Date.now()+(app.state?.timer_duration||1500)*1000).toISOString()},running?'timer_pause':'timer_start')};
$('#timer-reset').onclick=()=>updateState({timer_end_at:null,timer_duration:1500},'timer_reset');setInterval(renderTimer,1000);
function renderTimer(){const s=app.state;if(!s)return;const left=s.timer_end_at?Math.max(0,Math.ceil((new Date(s.timer_end_at)-Date.now())/1000)):s.timer_duration||1500;$('#timer-display').textContent=fmt(left);$('#timer-toggle').textContent=s.timer_end_at&&left>0?'Pause':'Start focus'}
async function copyLink(){
  try{await navigator.clipboard.writeText(location.href);toast('Invitation link copied')}
  catch{window.prompt('Copy this invitation link',location.href)}
}
$('#copy-link').onclick=copyLink;$('#copy-invite').onclick=copyLink;$('#leave-room').onclick=()=>{app.leavingIntentionally=true;app.channel?.unsubscribe();app.peer?.destroy();location.href=`${basePath}/`};
window.addEventListener('popstate',()=>location.reload());
window.addEventListener('pagehide',event=>{
  // Only treat this as "really leaving" when the person used the Leave Room button. A phone
  // backgrounding the tab (e.g. switching to WhatsApp) can also fire pagehide — that is NOT the
  // host quitting, and must not broadcast host-left or tear down the room for everyone else.
  if(!app.leavingIntentionally || event.persisted || !app.demo || !app.peer)return;
  if(app.isHost)broadcastPeer({type:'host-left'});
  else if(app.hostConnection?.open)app.hostConnection.send({type:'leave'});
  app.peer.destroy();
});
function resumeP2PConnection(){
  if(!app.demo || !app.peer || app.leavingIntentionally)return;
  if(app.isHost){
    if(app.peer.disconnected)app.peer.reconnect(); // restore the host's signaling connection so new/returning guests can reach this room again
    return;
  }
  if(app.hostConnection?.open)return;
  app.joinAttempts=0;app.joinDeadline=Date.now()+5*60*1000; // give reconnecting up to 5 minutes before giving up
  if(app.peer.disconnected)app.peer.reconnect();else connectToHost();
}
window.addEventListener('online',resumeP2PConnection);
document.addEventListener('visibilitychange',()=>{if(document.visibilityState==='visible')resumeP2PConnection()});

