// Запуск пульта. В приложении хранилище (data/store.json) приходит из Rust не сразу: пульт запускаем, когда оно загружено.
// Иначе настройки, которые moderator.js читает при загрузке (свои анимации, сетка, команды чата, свёрнутые папки, вкладка),
// взялись бы по умолчанию, и первая же запись затёрла бы сохранённые.
(function(){
  'use strict';
  const start = () => {
    for(const src of ['streamer.js?v=10', 'raffle.js?v=7', 'raffle-stages.js?v=1', 'raffle-prizes.js?v=1', 'raffle-people.js?v=1', 'raffle-run.js?v=1', 'raffle-tab.js?v=1', 'stage-fx.js?v=1', 'moderator.js?v=23', 'appsound-dialog.js?v=1', 'appsound.js?v=1', 'recording.js?v=1', 'broadcast.js?v=10', 'draw.js?v=5', 'cursors.js?v=4','ui.js?v=23']){
      const s = document.createElement('script'); s.src = src; s.async = false;   // по порядку: ui.js нужен готовый moderator.js, а boot() в moderator.js — готовый streamer.js
      document.body.appendChild(s);
    }
  };
  window.HudiniStore.ready.then(start, start);
})();
