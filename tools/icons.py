# Собирает icons.js: эмодзи пульта → линейные иконки Lucide (npm pack lucide-static@1.68.0, распаковать, передать путь к icons/)
import re, json, os, sys
SRC=sys.argv[1] if len(sys.argv)>1 else 'node_modules/lucide-static/icons'
M={'💬':'message-circle','👁':'eye','✓':'check','📋':'clipboard','🎞':'film','⚡':'zap','🎯':'crosshair','⚠':'triangle-alert','🗑':'trash-2','🙈':'eye-off',
'🧹':'brush-cleaning','🔊':'volume-2','⏸':'pause','💾':'save','➕':'plus','⚙':'settings','⬇':'arrow-down','⬆':'arrow-up','↺':'rotate-ccw','⏹':'square',
'👥':'users','✕':'x','🎛':'sliders-horizontal','❓':'circle-help','🔓':'lock-open','⏱':'hourglass','♻':'recycle','📁':'folder-open','🖼':'image','⏲':'timer',
'🔢':'hash','🎉':'party-popper','📚':'library','🔗':'link','🎬':'clapperboard','👋':'hand','⏳':'hourglass','📅':'calendar','🕐':'clock','📊':'chart-column',
'🎁':'gift','📷':'camera','💥':'sparkles','🎰':'dices','🔒':'lock','★':'star','🔐':'lock-keyhole','✎':'pencil','✏':'pencil','🔑':'key-round','🖱':'mouse-pointer-2',
'⏮':'skip-back','🔁':'repeat','✅':'circle-check','📖':'book-open','📐':'ruler','🆕':'badge-plus','🔍':'search','⛓️‍💥':'unlink','🎄':'tree-pine','✋':'hand',
'🖐':'hand','🖥':'monitor','🏆':'trophy','⚔':'swords','⚖':'scale','🃏':'gallery-horizontal-end','💡':'lightbulb','🔤':'type','⏪':'rewind','⏩':'fast-forward',
'🏠':'house','🌐':'globe','🟣':'circle','⌛':'hourglass','✂':'scissors','↻':'rotate-cw','📍':'map-pin','📌':'pin','🎓':'graduation-cap','⌨':'keyboard',
'🐞':'bug','✨':'sparkles','🌊':'waves','⬅':'arrow-left','🔄':'refresh-cw','▶':'play','🔉':'volume-1','🔇':'volume-x','📺':'tv','🎵':'music','🎤':'mic',
'📸':'camera','🔔':'bell','🧭':'compass','🧩':'puzzle','🪄':'wand-sparkles','📦':'package','🛡':'shield','❤':'heart','💀':'skull','🔥':'flame','🎨':'palette','🖌':'brush',
'🧪':'flask-conical','📝':'notebook-pen','📎':'paperclip','🗂':'folder','🔧':'wrench','🧰':'toolbox','📤':'upload','📥':'download','🔌':'plug','📡':'radio-tower',
'🖨':'printer','💻':'laptop','📱':'smartphone','🗺':'map','🚀':'rocket','⭐':'star','👤':'user','🧑':'user','👑':'crown','🔀':'shuffle','🎲':'dices','💰':'coins','💲':'dollar-sign',
'🙌':'hand-heart','👍':'thumbs-up','👎':'thumbs-down','🚫':'ban','⛔':'ban','❌':'circle-x','✖':'x','⏰':'alarm-clock','📣':'megaphone','📢':'megaphone','🎮':'gamepad-2','🕹':'joystick','🧱':'brick-wall',
'🗒':'sticky-note','🗓':'calendar-days','🏁':'flag','🚩':'flag','🔦':'flashlight','🎚':'sliders-vertical','💫':'sparkle','🌀':'loader','📶':'signal','🧊':'box','🪟':'app-window','🔙':'undo-2','🎙':'mic',
'⏷':'chevron-down','⏵':'chevron-right','🗐':'copy','🚪':'log-out','🛈':'info'}
icons={}
miss=[]
for e,n in M.items():
    f=f'{SRC}/{n}.svg'
    if not os.path.exists(f): miss.append((e,n)); continue
    s=open(f).read()
    inner=re.search(r'<svg[^>]*>\s*(.*)</svg>', s, re.S).group(1)
    inner=re.sub(r'\s*\n\s*','',inner).replace(' />','/>')
    icons[e]=inner
print('missing',miss, file=sys.stderr)
# свой цилиндр для бренда: форма web/site/favicon.svg одним цветом
icons['🎩']='<g fill="currentColor" stroke="none"><path d="M6.5 2.7h11a1.1 1.1 0 0 1 1.1 1.1v10.3H5.4V3.8a1.1 1.1 0 0 1 1.1-1.1z"/><path d="M5.4 16.4h13.2v1.6H5.4z"/><rect x="1" y="17.9" width="22" height="3.4" rx="1.7"/></g>'
# свои значки: по центру, лента с указателем сверху, колесо, капсула-шарик
icons['⊡']='<rect x="3" y="3" width="18" height="18" rx="2"/><circle cx="12" cy="12" r="3"/>'
icons['📼']='<path d="M8.5 2h7L12 6.5z" fill="currentColor"/><rect x="1.5" y="9" width="21" height="12" rx="2"/><path d="M8.5 9v12M15.5 9v12"/>'
icons['🎡']='<circle cx="12" cy="12" r="10"/><circle cx="12" cy="12" r="2"/><path d="M12 2v8M12 14v8M2 12h8M14 12h8M4.9 4.9l5.7 5.7M13.4 13.4l5.7 5.7M19.1 4.9l-5.7 5.7M10.6 13.4l-5.7 5.7"/>'
icons['🔮']='<circle cx="12" cy="12" r="9.5"/><path d="M2.5 12c2.4 2.3 5.6 3.4 9.5 3.4s7.1-1.1 9.5-3.4"/><path d="M6.6 8.6a6.2 6.2 0 0 1 4.2-3.4"/>'
js='// Линейные иконки вместо эмодзи (наборы Lucide, ISC: shared/icons/LICENSE-lucide). Собирает tools/icons.py\nconst HUDINI_ICONS = '+json.dumps(icons, ensure_ascii=False, separators=(',',':'))+';\n'
p='web/shared/icons.js'; old=open(p).read() if os.path.exists(p) else ''; rest=old.split('\n',2)[2] if old.count('\n')>=2 else ''; open(p,'w').write(js+rest)
print(len(icons), len(js))
