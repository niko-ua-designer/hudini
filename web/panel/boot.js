// Запуск пульта. В приложении хранилище (data/store.json) приходит из Rust не сразу: пульт запускаем, когда оно загружено.
// Иначе настройки, которые moderator.js читает при загрузке (свои анимации, сетка, команды чата, свёрнутые папки, вкладка),
// взялись бы по умолчанию, и первая же запись затёрла бы сохранённые.
(function(){
  'use strict';
  const start = () => {
    for(const src of ['streamer.js?v=12', 'raffle.js?v=9', 'raffle-stages.js?v=1', 'raffle-prizes.js?v=2', 'raffle-toys.js?v=1', 'raffle-people.js?v=1', 'raffle-run.js?v=1', 'raffle-tab.js?v=3', 'stage-fx.js?v=2', 'dom.js?v=1', 'host/api.js?v=1', 'moderator.js?v=25', 'appsound-dialog.js?v=1', 'appsound.js?v=1', 'recording.js?v=1', 'broadcast.js?v=11', 'draw.js?v=6', 'cursors.js?v=4','ui.js?v=25', 'people.js?v=2', 'host/emotes.js?v=1', 'host/notices.js?v=1', 'host/room.js?v=2', 'host/settings.js?v=1', 'host/live.js?v=1', 'host/program.js?v=1']){
      const s = document.createElement('script'); s.src = src; s.async = false;   // по порядку: ui.js нужен готовый moderator.js, а boot() в moderator.js — готовый streamer.js
      document.body.appendChild(s);
    }
  };
  window.HudiniStore.ready.then(start, start);
})();
