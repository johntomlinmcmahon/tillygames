// Shows the live play count (GoatCounter page views of the game's play URL).
// Needs "Allow adding visitor counts on your website" enabled in GoatCounter settings.
(function(){
  var box=document.getElementById('plays-fact');if(!box)return;
  var url='https://tillygames.goatcounter.com/counter/'+encodeURIComponent(box.getAttribute('data-path'))+'.json';
  fetch(url).then(function(r){if(!r.ok)throw 0;return r.json()}).then(function(d){
    var n=parseInt(String(d.count).replace(/[^0-9]/g,''),10);
    if(!(n>0))return;
    document.getElementById('plays-count').textContent=n.toLocaleString('en-US');
    box.hidden=false;
  }).catch(function(){});
})();
