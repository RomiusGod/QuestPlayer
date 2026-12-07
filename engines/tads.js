/*! QuestPlayer — модуль движка TADS.
 *
 *  GlkOte 2.3.7, Dialog — © Andrew Plotkin (MIT), взяты из этого же проекта
 *  (engines/glulx.js) без изменений. Единственная правка GlkOte: контент-
 *  апдейт во время ожидания ввода пишется в лог, а не в ошибку
 *  (так RemGlk себя ведёт при сохранении).
 *  TADS 3.1.3 — © Michael J. Roberts, сборка emglken 0.7.2
 *  (© Dannii Willis, MIT; сам TADS — GPL-2.0), WebAssembly.
 *
 *  Модуль не знает про интерфейс, палитру, i18n и свои сейвы. Подпись
 *  и запуск — через контракт window.TadsEngine (engines/README.md).
 *
 *  Рядом лежит tads.wasm — движок грузит его сам, по своему адресу.
 */

(function () {
'use strict';

var GlkOteClass=function(){let is_inited=false;let game_interface=null;let dom_context=undefined;let dom_prefix='';let localization_map={};let windowport_id='windowport';let gameport_id='gameport';let errorpane_id='errorpane';let errorcontent_id='errorcontent';let loadingpane_id='loadingpane';let max_buffer_length=800;let generation=0;let generation_sent=-1;let disabled=false;let loading_visible=null;let error_visible=false;let windowdic=null;let current_metrics=null;let current_devpixelratio=null;let current_viewportheight=null;let orig_gameport_margins=null;let last_known_focus=0;let last_known_paging=0;let windows_paging_count=0;const graphics_draw_queue=[];let request_timer=null;let request_timer_interval=null;let resize_timer=null;let arrange_retries=0;let retry_timer=null;let is_mobile=false;const perform_paging=true;let detect_external_links=false;let regex_external_links=null;let debug_out_handler=null;let Dialog=null;let Blorb=null;const NBSP='\xa0';const ZWJ='\u200D';const approx_scroll_width=20;const moreprompt_margin=4;const inputel_minwidth=200;const key_codes={KEY_BACKSPACE:8,KEY_TAB:9,KEY_RETURN:13,KEY_ESC:27,KEY_LEFT:37,KEY_UP:38,KEY_RIGHT:39,KEY_DOWN:40,KEY_DELETE:46,KEY_HOME:36,KEY_END:35,KEY_PAGEUP:33,KEY_PAGEDOWN:34,KEY_INSERT:45};const terminator_key_names={escape:key_codes.KEY_ESC,func1:112,func2:113,func3:114,func4:115,func5:116,func6:117,func7:118,func8:119,func9:120,func10:121,func11:122,func12:123};const terminator_key_values={};let recording=false;let recording_state=null;let recording_handler=null;let recording_handler_url=null;const recording_context={};const image_cache={};function glkote_init(iface){if(!iface&&window.Game)
iface=window.Game;if(!iface){glkote_error('No game interface object has been provided.');return;}
if(!iface.accept){glkote_error('The game interface object must have an accept() function.');return;}
game_interface=iface;if(!window.jQuery||!jQuery.fn.jquery){glkote_error('The jQuery library has not been loaded.');return;}
const version=jQuery.fn.jquery.split('.');if(version.length<2||version[0]<1||(version[0]==1&&version[1]<9)){glkote_error('This version of the jQuery library is too old. (Version '+jQuery.fn.jquery+' found; 1.9.0 required.)');return;}
for(const val in terminator_key_names){terminator_key_values[terminator_key_names[val]]=val;}
is_mobile=('ontouchstart'in window);windowdic=new Map();if(iface.localize)
localization_map=iface.localize;if(iface.dom_prefix)
dom_prefix=iface.dom_prefix;if(iface.windowport)
windowport_id=iface.windowport;if(iface.gameport)
gameport_id=iface.gameport;if(iface.errorpane)
errorpane_id=iface.errorpane;if(iface.errorcontent)
errorcontent_id=iface.errorcontent;if(iface.loadingpane)
loadingpane_id=iface.loadingpane;const el=$('#'+windowport_id,dom_context);if(!el.length){glkote_error('Cannot find windowport element #'+windowport_id+' in this document.');return;}
el.empty();if(perform_paging)
$(document).on('keypress',evhan_doc_keypress);$(window).on('resize',evhan_doc_resize);current_devpixelratio=window.devicePixelRatio||1;const gameport=$('#'+gameport_id,dom_context);const gameparent=gameport.offsetParent();orig_gameport_margins={top:gameport.offset().top,bottom:$(window).height()-(gameport.offset().top+gameport.outerHeight()),parenttop:gameparent.offset().top,};if(window.matchMedia){window.matchMedia('screen and (min-resolution: 1.5dppx)').addListener(evhan_doc_pixelreschange);window.matchMedia('screen and (min-resolution: 2dppx)').addListener(evhan_doc_pixelreschange);window.matchMedia('screen and (min-resolution: 3dppx)').addListener(evhan_doc_pixelreschange);window.matchMedia('screen and (min-resolution: 4dppx)').addListener(evhan_doc_pixelreschange);}
const res=measure_window();if(jQuery.type(res)==='string'){glkote_error(res);return;}
current_metrics=res;create_resize_sensor();if(iface.max_buffer_length)
max_buffer_length=iface.max_buffer_length;detect_external_links=iface.detect_external_links;if(detect_external_links){regex_external_links=iface.regex_external_links;if(!regex_external_links){if(detect_external_links=='search'){regex_external_links=RegExp('\\b((?:https?://)(?:[^\\s()<>]+|\\(([^\\s()<>]+|(\\([^\\s()<>]+\\)))*\\))+(?:\\(([^\\s()<>]+|(\\([^\\s()<>]+\\)))*\\)|[^\\s`!()\\[\\]{};:\'".,<>?\u00ab\u00bb\u201c\u201d\u2018\u2019]))','i');}
else{regex_external_links=RegExp('^https?:','i');}}}
if(iface.recording_url){recording=true;recording_handler=recording_standard_handler;recording_handler_url=iface.recording_url;}
if(iface.recording_handler){recording=true;recording_handler=iface.recording_handler;recording_handler_url='(custom handler)';}
if(recording){const qparams=get_query_params();const flag=qparams['feedback'];if(jQuery.type(flag)!='undefined'&&flag!='1'){recording=false;glkote_log('User has opted out of transcript recording.');}
else{let sessionid=null;try{sessionid=crypto.randomUUID();}
catch(ex){sessionid=(new Date().getTime())+''+(Math.ceil(Math.random()*10000));}
recording_state={sessionId:sessionid,input:null,output:null,timestamp:0,outtimestamp:0};if(iface.recording_label)
recording_state.label=iface.recording_label;if(iface.recording_format=='simple')
recording_state.format='simple';else
recording_state.format='glkote';glkote_log('Transcript recording active: session '+recording_state.sessionId+' "'+recording_state.label+'", destination '+recording_handler_url);}}
if(iface.debug_commands){let debugmod=window.GiDebug;if(iface.debug_commands!=true)
debugmod=iface.debug_commands;if(!debugmod){glkote_log('The debug_commands option is set, but there is no GiDebug module.');}
else{debugmod.init(evhan_debug_command);debug_out_handler=debugmod.output;if(iface.debug_console_open)
debugmod.open();}}
if(iface.Blorb){Blorb=iface.Blorb;}
if(iface.Dialog){Dialog=iface.Dialog;}
else if(window.DialogClass){Dialog=new window.DialogClass();}
if(Dialog&&!Dialog.inited()){const dialogiface={GlkOte:this};if(iface.dialog_dom_prefix){dialogiface.dom_prefix=iface.dialog_dom_prefix;}
if(iface.localize){dialogiface.localize=iface.localize;}
if(Dialog.init_async){Dialog.init_async(dialogiface,function(){finish_init(iface);});return;}
else if(Dialog.init){Dialog.init(dialogiface);}}
finish_init(iface);}
function finish_init(iface){is_inited=true;if(!iface.font_load_delay){send_response('init',null,current_metrics);}
else{disabled=true;defer_func(function(){disabled=false;current_metrics=measure_window();send_response('init',null,current_metrics);});}}
function glkote_inited(){return is_inited;}
function measure_window(){const metrics={};const gameport=$('#'+gameport_id,dom_context);if(!gameport.length)
return'Cannot find gameport element #'+gameport_id+' in this document.';$('#'+dom_prefix+'layouttestpane',dom_context).remove();metrics.width=Math.max(0,gameport.width()-1);metrics.height=Math.max(0,gameport.height()-1);const layout_test_pane=$('<div>',{id:dom_prefix+'layout_test_pane'});layout_test_pane.text('This should not be visible');layout_test_pane.css({position:'absolute',visibility:'hidden',left:'-1000px'});const line=$('<div>');line.append($('<span>',{'class':'Style_normal'}).text('12345678'));const gridwin=$('<div>',{'class':'WindowFrame GridWindow'});const gridline1=line.clone().addClass('GridLine').appendTo(gridwin);const gridline2=line.clone().addClass('GridLine').appendTo(gridwin);const gridspan=gridline1.children('span');layout_test_pane.append(gridwin);const bufwin=$('<div>',{'class':'WindowFrame BufferWindow'});const bufline1=line.clone().addClass('BufferLine').appendTo(bufwin);const bufline2=line.clone().addClass('BufferLine').appendTo(bufwin);const invcurspan=$('<span>',{'class':'InvisibleCursor'});bufline2.append(invcurspan);const bufspan=bufline1.children('span');layout_test_pane.append(bufwin);const graphwin=$('<div>',{'class':'WindowFrame GraphicsWindow'});const graphcanvas=$('<canvas>');graphcanvas.attr('width',64);graphcanvas.attr('height',32);graphwin.append(graphcanvas);layout_test_pane.append(graphwin);gameport.append(layout_test_pane);function get_size(el){return{width:el.outerWidth(),height:el.outerHeight()};}
let winsize=get_size(gridwin);let spansize=get_size(gridspan);let line1size=get_size(gridline1);let line2size=get_size(gridline2);metrics.gridcharheight=Math.max(1,gridline2.position().top-gridline1.position().top);metrics.gridcharwidth=Math.max(1,gridspan.width()/8);metrics.gridmarginx=winsize.width-spansize.width;metrics.gridmarginy=winsize.height-(line1size.height+line2size.height);winsize=get_size(bufwin);spansize=get_size(bufspan);line1size=get_size(bufline1);line2size=get_size(bufline2);metrics.buffercharheight=Math.max(1,bufline2.position().top-bufline1.position().top);metrics.buffercharwidth=Math.max(1,bufspan.width()/8);metrics.buffermarginx=winsize.width-spansize.width;metrics.buffermarginy=winsize.height-(line1size.height+line2size.height)+2;winsize=get_size(graphwin);const canvassize=get_size(graphcanvas);metrics.graphicsmarginx=winsize.width-canvassize.width;metrics.graphicsmarginy=winsize.height-canvassize.height;layout_test_pane.remove();metrics.outspacingx=0;metrics.outspacingy=0;metrics.inspacingx=0;metrics.inspacingy=0;if(game_interface.spacing!=undefined){metrics.outspacingx=game_interface.spacing;metrics.outspacingy=game_interface.spacing;metrics.inspacingx=game_interface.spacing;metrics.inspacingy=game_interface.spacing;}
if(game_interface.outspacing!=undefined){metrics.outspacingx=game_interface.outspacing;metrics.outspacingy=game_interface.outspacing;}
if(game_interface.inspacing!=undefined){metrics.inspacingx=game_interface.inspacing;metrics.inspacingy=game_interface.inspacing;}
if(game_interface.inspacingx!=undefined)
metrics.inspacingx=game_interface.inspacingx;if(game_interface.inspacingy!=undefined)
metrics.inspacingy=game_interface.inspacingy;if(game_interface.outspacingx!=undefined)
metrics.outspacingx=game_interface.outspacingx;if(game_interface.outspacingy!=undefined)
metrics.outspacingy=game_interface.outspacingy;return metrics;}
function metrics_match(met1,met2){if(met1.width!=met2.width)
return false;if(met1.height!=met2.height)
return false;if(met1.gridcharwidth!=met2.gridcharwidth)
return false;if(met1.gridcharheight!=met2.gridcharheight)
return false;if(met1.buffercharwidth!=met2.buffercharwidth)
return false;if(met1.buffercharheight!=met2.buffercharheight)
return false;return true;}
function create_resize_sensor(){const gameport=$('#'+gameport_id,dom_context);if(!gameport.length){console.log('Cannot find gameport element #'+gameport_id+' in this document.');return;}
function evhan(ents){evhan_doc_resize();}
try{let observer=new ResizeObserver(evhan);observer.observe(gameport.get(0));}catch(ex){console.log('ResizeObserver is not available in this browser.');}
if(is_mobile&&window.visualViewport){$(visualViewport).on('resize',evhan_viewport_resize);}}
function glkote_update(arg){hide_loading();let autorestore=null;if(arg.autorestore&&generation==0)
autorestore=arg.autorestore;if(recording&&!autorestore){recording_send(arg);}
if(arg.debugoutput&&debug_out_handler){debug_out_handler(arg.debugoutput);}
if(arg.type=='error'){glkote_error(arg.message);return;}
if(arg.type=='pass'){return;}
if(arg.type=='retry'){if(!retry_timer){glkote_log('Event has timed out; will retry...');show_loading();retry_timer=delay_func(2,retry_update);}
else{glkote_log('Event has timed out, but a retry is already queued!');}
return;}
if(arg.type!='update'){glkote_log('Ignoring unknown message type '+arg.type+'.');return;}
if(arg.gen==generation){glkote_log('Ignoring repeated generation number: '+generation);return;}
if(arg.gen<generation){glkote_log('Ignoring out-of-order generation number: got '+arg.gen+', currently at '+generation);return;}
generation=arg.gen;if(disabled){for(const win of windowdic.values()){if(win.inputel){win.inputel.prop('disabled',false);}}
disabled=false;}
if(arg.input!=null)
accept_inputcancel(arg.input);if(arg.windows!=null)
accept_windowset(arg.windows);if(arg.content!=null)
accept_contentset(arg.content);if(arg.input!=null)
accept_inputset(arg.input);if(arg.timer!==undefined)
accept_timerrequest(arg.timer);if(arg.specialinput!=null)
accept_specialinput(arg.specialinput);for(const win of windowdic.values()){if(win.type=='buffer'&&win.needscroll){win.needscroll=false;if(!win.needspaging){const frameel=win.frameel;if(!perform_paging){frameel.scrollTop(frameel.get(0).scrollHeight);win.needspaging=false;win.scrolledtoend=true;}
else{frameel.scrollTop(win.topunseen-current_metrics.buffercharheight);const frameheight=frameel.outerHeight();win.scrolledtoend=frameel.scrollTop()+frameheight+moreprompt_margin>=frameel.get(0).scrollHeight;win.pagefrommark=win.topunseen;const realbottom=buffer_last_line_top_offset(win);let newtopunseen=frameel.scrollTop()+frameheight;if(newtopunseen>realbottom)
newtopunseen=realbottom;if(win.topunseen<newtopunseen)
win.topunseen=newtopunseen;if(frameel.scrollTop()+frameheight+moreprompt_margin>=frameel.get(0).scrollHeight){win.needspaging=false;}
else if(frameheight<=current_metrics.buffercharheight){win.needspaging=false;}
else{win.needspaging=true;}}
let moreel=$('#'+dom_prefix+'win'+win.id+'_moreprompt',dom_context);let prevel=$('#'+dom_prefix+'win'+win.id+'_prevmark',dom_context);if(!win.needspaging){if(moreel.length)
moreel.remove();if(prevel.length)
prevel.remove();}
else{if(!moreel.length){moreel=$('<div>',{id:dom_prefix+'win'+win.id+'_moreprompt','class':'MorePrompt'});moreel.text(localize('glkote_more'));const morex=win.coords.right+approx_scroll_width;const morey=win.coords.bottom;moreel.css({bottom:morey+'px',right:morex+'px'});$('#'+windowport_id,dom_context).append(moreel);}
if(!prevel.length){prevel=$('<div>',{id:dom_prefix+'win'+win.id+'_prevmark','class':'PreviousMark'});frameel.prepend(prevel);}
prevel.css('top',(win.pagefrommark+'px'));}}}
else if(win.type=='buffer'){if(win.scrolledtoend){const frameel=win.frameel;frameel.scrollTop(frameel.get(0).scrollHeight);}}}
readjust_paging_focus(false);disabled=false;if(arg.disable||arg.specialinput){disabled=true;for(const win of windowdic.values()){if(win.inputel){win.inputel.prop('disabled',true);}}}
let newinputwin=0;if(!disabled&&!windows_paging_count){for(const win of windowdic.values()){if(win.input){if(!newinputwin||win.id==last_known_focus)
newinputwin=win.id;}}}
if(newinputwin){const win=windowdic.get(newinputwin);if(win.inputel){win.inputel.focus();}}
if(autorestore){if(autorestore.history){for(const[winid,ls]of Object.entries(autorestore.history)){const win=windowdic.get(winid);if(win!=null){win.history=ls.slice(0);win.historypos=win.history.length;}}}
if(autorestore.defcolor){for(const[winid,val]of Object.entries(autorestore.defcolor)){const win=windowdic.get(winid);if(win!=null){win.defcolor=val;}}}
if(autorestore.recording_sessionid){if(recording&&recording_state){recording_state.sessionId=autorestore.recording_sessionid;glkote_log('Transcript recording restored: session '+recording_state.sessionId+' "'+recording_state.label+'", destination '+recording_handler_url);}}
for(const win of windowdic.values()){if(win.type=='buffer'){window_scroll_to_bottom(win);}}
if(!(autorestore.metrics&&autorestore.metrics.width==current_metrics.width&&autorestore.metrics.height==current_metrics.height)){current_metrics.width+=2;evhan_doc_resize();}}}
function accept_windowset(arg){for(const win of windowdic.values()){win.inplace=false;}
arg.forEach(accept_one_window);const closewins=[];for(const win of windowdic.values()){if(!win.inplace){closewins.push(win);}}
for(const win of closewins){close_one_window(win);}}
function accept_one_window(arg){let frameel,win;if(!arg){return;}
win=windowdic.get(arg.id);if(win==null){win={id:arg.id,type:arg.type,rock:arg.rock};windowdic.set(arg.id,win);let typeclass;if(win.type=='grid')
typeclass='GridWindow';if(win.type=='buffer')
typeclass='BufferWindow';if(win.type=='graphics')
typeclass='GraphicsWindow';const rockclass='WindowRock_'+arg.rock;frameel=$('<div>',{id:dom_prefix+'window'+arg.id,'class':'WindowFrame HasNoInputField '+typeclass+' '+rockclass});frameel.data('winid',arg.id);frameel.on('mousedown',arg.id,evhan_window_mousedown);if(perform_paging&&win.type=='buffer')
frameel.on('scroll',arg.id,evhan_window_scroll);if(win.type=='grid'||win.type=='graphics')
frameel.on('click',win.id,evhan_input_mouse_click);if(win.type=='buffer')
frameel.attr({'aria-live':'polite','aria-atomic':'false','aria-relevant':'additions'});win.frameel=frameel;win.gridheight=0;win.gridwidth=0;win.input=null;win.inputel=null;win.terminators={};win.reqhyperlink=false;win.reqmouse=false;win.needscroll=false;win.needspaging=false;win.scrolledtoend=true;win.topunseen=0;win.pagefrommark=0;win.coords={left:null,top:null,right:null,bottom:null};win.history=new Array();win.historypos=0;$('#'+windowport_id,dom_context).append(frameel);}
else{frameel=win.frameel;if(win.type!=arg.type)
glkote_error('Window '+arg.id+' was created with type '+win.type+', but now is described as type '+arg.type);}
win.inplace=true;if(win.type=='grid'){if(arg.gridheight>win.gridheight){for(let ix=win.gridheight;ix<arg.gridheight;ix++){const el=$('<div>',{id:dom_prefix+'win'+win.id+'_ln'+ix,'class':'GridLine'});el.append(NBSP);win.frameel.append(el);}}
if(arg.gridheight<win.gridheight){for(let ix=arg.gridheight;ix<win.gridheight;ix++){const el=$('#'+dom_prefix+'win'+win.id+'_ln'+ix,dom_context);if(el.length)
el.remove();}}
win.gridheight=arg.gridheight;win.gridwidth=arg.gridwidth;}
if(win.type=='buffer'){}
if(win.type=='graphics'){let el=$('#'+dom_prefix+'win'+win.id+'_canvas',dom_context);if(!el.length){win.graphwidth=arg.graphwidth;win.graphheight=arg.graphheight;win.defcolor='#FFF';el=$('<canvas>',{id:dom_prefix+'win'+win.id+'_canvas'});win.backpixelratio=1;const ctx=canvas_get_2dcontext(el);if(ctx){win.backpixelratio=ctx.webkitBackingStorePixelRatio||ctx.mozBackingStorePixelRatio||ctx.msBackingStorePixelRatio||ctx.oBackingStorePixelRatio||ctx.backingStorePixelRatio||1;}
win.scaleratio=current_devpixelratio/win.backpixelratio;el.attr('width',win.graphwidth*win.scaleratio);el.attr('height',win.graphheight*win.scaleratio);el.css('width',(win.graphwidth+'px'));el.css('height',(win.graphheight+'px'));win.frameel.css('background-color',win.defcolor);if(ctx){ctx.setTransform(win.scaleratio,0,0,win.scaleratio,0,0);}
win.frameel.append(el);}
else{if(win.graphwidth!=arg.graphwidth||win.graphheight!=arg.graphheight){win.graphwidth=arg.graphwidth;win.graphheight=arg.graphheight;el.attr('width',win.graphwidth*win.scaleratio);el.attr('height',win.graphheight*win.scaleratio);el.css('width',(win.graphwidth+'px'));el.css('height',(win.graphheight+'px'));const ctx=canvas_get_2dcontext(el);if(ctx){ctx.setTransform(win.scaleratio,0,0,win.scaleratio,0,0);ctx.fillStyle=win.defcolor;ctx.fillRect(0,0,win.graphwidth,win.graphheight);ctx.fillStyle='#000000';}
win.frameel.css('background-color',win.defcolor);const funcarg=win.id;defer_func(function(){send_window_redraw(funcarg);});}}}
const right=current_metrics.width-(arg.left+arg.width);const bottom=current_metrics.height-(arg.top+arg.height);const styledic={left:arg.left+'px',top:arg.top+'px'};win.coords.left=arg.left;win.coords.top=arg.top;win.coords.right=right;win.coords.bottom=bottom;frameel.css(styledic);frameel.outerWidth(arg.width);frameel.outerHeight(arg.height);}
function close_one_window(win){win.frameel.remove();windowdic.delete(win.id);win.frameel=null;const moreel=$('#'+dom_prefix+'win'+win.id+'_moreprompt',dom_context);if(moreel.length)
moreel.remove();}
function accept_contentset(arg){arg.forEach(accept_one_content);}
function accept_one_content(arg){const win=windowdic.get(arg.id);if(win==null){glkote_error('Got content update for window '+arg.id+', which does not exist.');return;}
if(win.input&&win.input.type=='line'){glkote_log('content update while awaiting line input in window '+arg.id);}
win.needscroll=true;if(win.type=='grid'){const lines=arg.lines;for(let ix=0;ix<lines.length;ix++){const linearg=lines[ix];const linenum=linearg.line;const content=linearg.content;const lineel=$('#'+dom_prefix+'win'+win.id+'_ln'+linenum,dom_context);if(!lineel.length){glkote_error('Got content for nonexistent line '+linenum+' of window '+arg.id+'.');continue;}
if(!content||!content.length){lineel.text(NBSP);}
else{lineel.empty();for(let sx=0;sx<content.length;sx++){const rdesc=content[sx];let rstyle,rtext,rlink;if(jQuery.type(rdesc)==='object'){if(rdesc.special!==undefined)
continue;rstyle=rdesc.style;rtext=rdesc.text;rlink=rdesc.hyperlink;}
else{rstyle=rdesc;sx++;rtext=content[sx];rlink=undefined;}
const el=$('<span>',{'class':'Style_'+rstyle});if(rlink==undefined){insert_text_detecting(el,rtext);}
else{const ael=$('<a>',{'href':'#','class':'Internal'});ael.text(rtext);ael.on('click',build_evhan_hyperlink(win.id,rlink));el.append(ael);}
lineel.append(el);}}}}
if(win.type=='buffer'){let text=arg.text;if(win.inputel){win.inputel.detach();}
let cursel=$('#'+dom_prefix+'win'+win.id+'_cursor',dom_context);if(cursel.length)
cursel.remove();cursel=null;if(arg.clear){win.frameel.empty();win.topunseen=0;win.pagefrommark=0;}
if(text===undefined)
text=[];for(let ix=0;ix<text.length;ix++){const textarg=text[ix];const content=textarg.content;let divel=null;if(textarg.append){if(!content||!content.length)
continue;divel=buffer_last_line(win);}
if(divel==null){divel=$('<div>',{'class':'BufferLine BlankPara'});divel.data('blankpara',true);win.frameel.append(divel);}
if(textarg.flowbreak){divel.addClass('FlowBreak');}
if(!content||!content.length){if(divel.data('blankpara'))
divel.append($('<span>',{'class':'BlankLineSpan'}).text(' '));continue;}
if(divel.data('blankpara')){divel.data('blankpara',false);divel.removeClass('BlankPara');divel.empty();}
for(let sx=0;sx<content.length;sx++){const rdesc=content[sx];let rstyle,rtext,rlink;if(jQuery.type(rdesc)==='object'){if(rdesc.special!==undefined){if(rdesc.special=='image'){let imgurl=rdesc.url;if(Blorb&&Blorb.get_image_url){const newurl=Blorb.get_image_url(rdesc.image);if(newurl)
imgurl=newurl;}
let el=$('<img>',{src:imgurl});let winmaxwidth=rdesc.winmaxwidth;if(winmaxwidth===undefined)
winmaxwidth=1.0;if(winmaxwidth){el.css('max-width',percentstr(winmaxwidth));}
if(rdesc.widthratio===undefined){el.attr('width',''+rdesc.width);}
else{el.css('width',percentstr(rdesc.widthratio));}
if(rdesc.aspectwidth===undefined||rdesc.aspectheight===undefined){if(winmaxwidth&&rdesc.widthratio===undefined){el.css('aspect-ratio',ratiostr(rdesc.width,rdesc.height));}
else{el.attr('height',''+rdesc.height);}}
else{el.css('aspect-ratio',ratiostr(rdesc.aspectwidth,rdesc.aspectheight));}
if(rdesc.alttext)
el.attr('alt',rdesc.alttext);else
el.attr('alt','Image '+rdesc.image);switch(rdesc.alignment){case'inlineup':el.addClass('ImageInlineUp');break;case'inlinedown':el.addClass('ImageInlineDown');break;case'inlinecenter':el.addClass('ImageInlineCenter');break;case'marginleft':el.addClass('ImageMarginLeft');break;case'marginright':el.addClass('ImageMarginRight');break;default:el.addClass('ImageInlineUp');break;}
if(rdesc.hyperlink!=undefined){const ael=$('<a>',{'href':'#','class':'Internal'});ael.append(el);ael.on('click',build_evhan_hyperlink(win.id,rdesc.hyperlink));el=ael;}
divel.append(el);continue;}
glkote_log('Unknown special entry in line data: '+rdesc.special);continue;}
rstyle=rdesc.style;rtext=rdesc.text;rlink=rdesc.hyperlink;}
else{rstyle=rdesc;sx++;rtext=content[sx];rlink=undefined;}
const el=$('<span>',{'class':'Style_'+rstyle});if(rlink==undefined){insert_text_detecting(el,rtext);}
else{const ael=$('<a>',{'href':'#','class':'Internal'});ael.text(rtext);ael.on('click',build_evhan_hyperlink(win.id,rlink));el.append(ael);}
divel.append(el);}}
const parals=win.frameel.children();if(parals.length){const totrim=parals.length-max_buffer_length;if(totrim>0){const offtop=parals.get(totrim).offsetTop;win.topunseen-=offtop;if(win.topunseen<0)
win.topunseen=0;win.pagefrommark-=offtop;if(win.pagefrommark<0)
win.pagefrommark=0;for(let ix=0;ix<totrim;ix++){$(parals.get(ix)).remove();}}}
const divel=buffer_last_line(win);if(divel){const cursel=$('<span>',{id:dom_prefix+'win'+win.id+'_cursor','class':'InvisibleCursor'});const zwjel=$('<span>',{id:dom_prefix+'win'+win.id+'_curspos','class':'InvisiblePos'});zwjel.text(ZWJ);cursel.append(zwjel);divel.append(cursel);if(win.inputel){const inputel=win.inputel;const posleft=$('#'+dom_prefix+'win'+win.id+'_curspos',dom_context).offset().left-win.frameel.offset().left;const width=win.frameel.width()-(current_metrics.buffermarginx+posleft+2);if(width<inputel_minwidth){inputel.css({width:inputel_minwidth+'px',position:'',left:'',top:'',});}
else{inputel.css({width:width+'px',position:'absolute',left:'0px',top:'0px',});}
cursel.append(inputel);}}}
if(win.type=='graphics'){let draw=arg.draw;if(draw===undefined)
draw=[];const docall=(graphics_draw_queue.length==0);for(let ix=0;ix<draw.length;ix++){const op=draw[ix];const newop={winid:win.id};Object.assign(newop,op);graphics_draw_queue.push(newop);}
if(docall&&graphics_draw_queue.length>0){perform_graphics_ops(null);}}}
function accept_inputcancel(arg){const hasinput={};for(const argi of arg){if(argi.type)
hasinput[argi.id]=argi;}
for(const win of windowdic.values()){if(win.input){const argi=hasinput[win.id];if(argi==null||argi.gen>win.input.gen){win.input=null;win.frameel.addClass('HasNoInputField');win.frameel.removeClass('HasInputField');if(win.inputel){win.inputel.remove();win.inputel=null;}}}}}
function accept_inputset(arg){const hasinput={};const hashyperlink={};const hasmouse={};for(const argi of arg){if(argi.type)
hasinput[argi.id]=argi;if(argi.hyperlink)
hashyperlink[argi.id]=true;if(argi.mouse)
hasmouse[argi.id]=true;}
for(const win of windowdic.values()){win.reqhyperlink=hashyperlink[win.id];win.reqmouse=hasmouse[win.id];const argi=hasinput[win.id];if(argi==null)
continue;win.input=argi;win.frameel.addClass('HasInputField');win.frameel.removeClass('HasNoInputField');let maxlen=1;if(argi.type=='line')
maxlen=argi.maxlen;let newinputel=false;let inputel=win.inputel;if(inputel==null){newinputel=true;let classes='Input';if(argi.type=='line'){classes+=' LineInput';}
else if(argi.type=='char'){classes+=' CharInput';}
else{glkote_error('Window '+win.id+' has requested unrecognized input type '+argi.type+'.');}
inputel=$('<input>',{id:dom_prefix+'win'+win.id+'_input','class':classes,type:'text',maxlength:maxlen});if(is_mobile){if(maxlen<3)
inputel.attr('placeholder','\u2316');else
inputel.attr('placeholder',localize('glkote_taphere'));}
inputel.attr({'aria-live':'off','autocapitalize':'off',});if(argi.type=='line'){inputel.on('keypress',evhan_input_keypress);inputel.on('keydown',evhan_input_keydown);if(argi.initial)
inputel.val(argi.initial);win.terminators={};if(argi.terminators){for(let ix=0;ix<argi.terminators.length;ix++)
win.terminators[argi.terminators[ix]]=true;}}
else if(argi.type=='char'){inputel.on('keypress',evhan_input_char_keypress);inputel.on('keydown',evhan_input_char_keydown);inputel.on('input',evhan_input_char_input);}
inputel.on('focus',win.id,evhan_input_focus);inputel.data('winid',win.id);win.inputel=inputel;win.historypos=win.history.length;win.needscroll=true;}
if(win.type=='grid'){const lineel=$('#'+dom_prefix+'win'+win.id+'_ln'+argi.ypos,dom_context);if(!lineel.length){glkote_error('Window '+win.id+' has requested input at unknown line '+argi.ypos+'.');return;}
const pos=lineel.position();const xpos=pos.left+Math.round(argi.xpos*current_metrics.gridcharwidth);let width=Math.round(maxlen*current_metrics.gridcharwidth);const maxwidth=win.frameel.width()-(current_metrics.buffermarginx+xpos+2);if(width>maxwidth)
width=maxwidth;inputel.css({position:'absolute',left:xpos+'px',top:pos.top+'px',width:width+'px'});if(newinputel)
win.frameel.append(inputel);}
if(win.type=='buffer'){let cursel=$('#'+dom_prefix+'win'+win.id+'_cursor',dom_context);if(!cursel.length){cursel=$('<span>',{id:dom_prefix+'win'+win.id+'_cursor','class':'InvisibleCursor'});const zwjel=$('<span>',{id:dom_prefix+'win'+win.id+'_curspos','class':'InvisiblePos'});zwjel.text(ZWJ);cursel.append(zwjel);win.frameel.append(cursel);}
const posleft=$('#'+dom_prefix+'win'+win.id+'_curspos',dom_context).offset().left-win.frameel.offset().left;const width=win.frameel.width()-(current_metrics.buffermarginx+posleft+2);if(width<inputel_minwidth){inputel.css({width:inputel_minwidth+'px',position:'',left:'',top:'',});}
else{inputel.css({width:width+'px',position:'absolute',left:'0px',top:'0px',});}
if(newinputel)
cursel.append(inputel);}}}
function accept_timerrequest(arg){if(request_timer){window.clearTimeout(request_timer);request_timer=null;request_timer_interval=null;}
if(!arg){}
else{request_timer_interval=arg;request_timer=window.setTimeout(evhan_timer_event,request_timer_interval);}}
function accept_specialinput(arg){if(arg.type=='fileref_prompt'){let replyfunc=function(ref){send_response('specialresponse',null,'fileref_prompt',ref);};try{const writable=(arg.filemode!='read');Dialog.open(writable,arg.filetype,arg.gameid,replyfunc);}
catch(ex){GlkOte.log('Unable to open file dialog: '+ex);replyfunc=function(){send_response('specialresponse',null,'fileref_prompt',null);};defer_func(replyfunc);}}
else{glkote_error('Request for unknown special input type: '+arg.type);}}
function buffer_last_line(win){const divel=last_child_of(win.frameel);if(divel==null)
return null;if(divel.className.indexOf('BufferLine')<0)
return null;return $(divel);}
function buffer_last_line_top_offset(win){const divel=buffer_last_line(win);if(!divel||!divel.length)
return 0;return divel.get(0).offsetTop;}
function readjust_paging_focus(canfocus){windows_paging_count=0;let pageable_win=0;if(perform_paging){for(const win of windowdic.values()){if(win.needspaging){windows_paging_count+=1;if(!pageable_win||win.id==last_known_paging)
pageable_win=win.id;}}}
if(windows_paging_count){last_known_paging=pageable_win;}
if(!windows_paging_count&&canfocus){let newinputwin=0;if(!disabled&&!windows_paging_count){for(const win of windowdic.values()){if(win.input){if(!newinputwin||win.id==last_known_focus)
newinputwin=win.id;}}}
if(newinputwin){const win=windowdic.get(newinputwin);if(win.inputel){win.inputel.focus();}}}}
function glkote_get_interface(){return game_interface;}
function glkote_get_library(val){switch(val){case'Dialog':return Dialog;case'Blorb':return Blorb;}
return null;}
function glkote_get_dom_id(val){switch(val){case'windowport':return windowport_id;case'gameport':return gameport_id;case'errorpane':return errorpane_id;case'errorcontent':return errorcontent_id;case'loadingpane':return loadingpane_id;}
return val;}
function glkote_set_dom_context(val){dom_context=val;}
function glkote_get_dom_context(){return dom_context;}
function glkote_save_allstate(){const obj={metrics:{width:current_metrics.width,height:current_metrics.height},history:{}};for(const[winid,win]of windowdic.entries()){if(win.history&&win.history.length)
obj.history[winid]=win.history.slice(0);if(win.defcolor){if(obj.defcolor===undefined)
obj.defcolor={};obj.defcolor[winid]=win.defcolor;}}
if(recording&&recording_state){obj.recording_sessionid=recording_state.sessionId;}
return obj;}
function glkote_log(msg){if(window.__tqLogLine)
window.__tqLogLine('engine: '+msg);if(window.console&&console.log)
console.log(msg);else if(window.opera&&opera.postError)
opera.postError(msg);}
function glkote_error(msg){if(!msg)
msg='???';let el=document.getElementById(errorcontent_id);if(!el)return;remove_children(el);el.appendChild(document.createTextNode(msg));el=document.getElementById(errorpane_id);if(el.className=='WarningPane')
el.className=null;el.style.display='block';error_visible=true;hide_loading();if(window.__tqEngineError){try{window.__tqEngineError(msg);}catch(e){}}}
function glkote_warning(msg){if(error_visible)
return;if(!msg){$('#'+errorpane_id).hide();return;}
const el=document.getElementById(errorcontent_id);if(!el)return;remove_children(el);el.appendChild(document.createTextNode(msg));$('#'+errorpane_id).addClass('WarningPane');$('#'+errorpane_id).show();hide_loading();}
function glkote_extevent(val){send_response('external',null,val);}
function retry_update(){retry_timer=null;glkote_log('Retrying update...');send_response('refresh',null,null);}
function percentstr(num){let val=''+(num*100);if(val=='NaN'){console.log('bad value in percentstr',num);return'';}
let pos=val.indexOf('.');if(pos>=0)
val=val.slice(0,pos+4);return val+'%';}
function ratiostr(wid,hgt){if(!wid||!hgt){console.log('bad value in ratiostr',wid,hgt);return'';}
return''+wid+'/'+hgt;}
function hide_loading(){if(loading_visible==false)
return;loading_visible=false;const el=document.getElementById(loadingpane_id);if(el){el.style.display='none';}}
function show_loading(){if(loading_visible==true)
return;loading_visible=true;const el=document.getElementById(loadingpane_id);if(el){el.style.display='';}}
function remove_children(parent){const ls=parent.childNodes;while(ls.length>0){const obj=ls.item(0);parent.removeChild(obj);}}
function last_child_of(obj){const ls=obj.children();if(!ls||!ls.length)
return null;return ls.get(ls.length-1);}
function insert_text_detecting(el,val){if(!detect_external_links){el.append(document.createTextNode(val));return;}
if(detect_external_links=='match'){if(regex_external_links.test(val)){const ael=$('<a>',{'href':val,'class':'External','target':'_blank'});ael.text(val);el.append(ael);return;}}
else if(detect_external_links=='search'){while(true){const match=regex_external_links.exec(val);if(!match)
break;if(match.index>0){const prefix=val.substring(0,match.index);el.append(document.createTextNode(prefix));}
const ael=$('<a>',{'href':match[0],'class':'External','target':'_blank'});ael.text(match[0]);el.append(ael);val=val.substring(match.index+match[0].length);}
if(!val.length)
return;}
el.append(document.createTextNode(val));}
function canvas_get_2dcontext(canvasel){if(!canvasel||!canvasel.length)
return undefined;const canvas=canvasel.get(0);if(canvas&&canvas.getContext){return canvas.getContext('2d');}
return undefined;}
function perform_graphics_ops(loadedimg,loadedev){if(graphics_draw_queue.length==0){glkote_log('perform_graphics_ops called with no queued ops'+(loadedimg?' (plus image!)':''));return;}
while(graphics_draw_queue.length){const op=graphics_draw_queue[0];const win=windowdic.get(op.winid);if(!win){glkote_log('perform_graphics_ops: op for nonexistent window '+op.winid);graphics_draw_queue.shift();continue;}
const el=$('#'+dom_prefix+'win'+win.id+'_canvas',dom_context);const ctx=canvas_get_2dcontext(el);if(!ctx){glkote_log('perform_graphics_ops: op for nonexistent canvas '+win.id);graphics_draw_queue.shift();continue;}
const optype=op.special;switch(optype){case'setcolor':win.defcolor=op.color;break;case'fill':if(op.color===undefined)
ctx.fillStyle=win.defcolor;else
ctx.fillStyle=op.color;if(op.x===undefined){ctx.fillRect(0,0,win.graphwidth,win.graphheight);win.frameel.css('background-color',ctx.fillStyle);}
else{ctx.fillRect(op.x,op.y,op.width,op.height);}
ctx.fillStyle='#000000';break;case'image':const cachekey=(op.url||op.image);if(!loadedimg){const oldimg=image_cache[cachekey];if(oldimg&&oldimg.width>0&&oldimg.height>0){loadedimg=oldimg;loadedev=true;}
else{delete image_cache[cachekey];}}
if(!loadedimg){let imgurl=op.url;if(Blorb&&Blorb.get_image_url){const newurl=Blorb.get_image_url(op.image);if(newurl)
imgurl=newurl;}
const newimg=new Image();$(newimg).on('load',function(ev){perform_graphics_ops(newimg,ev);});$(newimg).on('error',function(){perform_graphics_ops(newimg,null);});newimg.src=imgurl;return;}
if(loadedev){image_cache[cachekey]=loadedimg;ctx.drawImage(loadedimg,op.x,op.y,op.width,op.height);}
loadedev=null;loadedimg=null;break;default:glkote_log('Unknown special entry in graphics content: '+optype);break;}
graphics_draw_queue.shift();}}
function delay_func(timeout,func)
{return window.setTimeout(func,timeout*1000);}
function defer_func(func)
{return window.setTimeout(func,0.01*1000);}
/* Ввод из строки команд и нативной панели. Тип запроса важен: если игра
   ждёт нажатие клавиши (char), ответ строкой (line) движок молча теряет,
   и ввод «залипает» до следующего хода. */
window.__tqSubmitFromNative=function(text){const val=String(text==null?'':text);let win=null;let cwin=null;
if(windowdic)for(const w of windowdic.values()){if(!w||!w.input)continue;if(w.input.type=='line'&&!win)
win=w;else if(w.input.type=='char'&&!cwin)
cwin=w;}
if(win)return submit_line_input(win,val,null)!==false;
if(cwin)return send_response('char',cwin,(val.length?val.charAt(0):'return'))!==false;
return false;};
/* Какой ввод ждёт игра: 'line', 'char' или ничего. */
window.__tqInputType=function(){if(!windowdic)return null;let res=null;
for(const w of windowdic.values()){if(!w||!w.input)continue;if(w.input.type=='char')return'char';if(w.input.type=='line')res='line';}
return res;};
function submit_line_input(win,val,termkey){let historylast=null;if(win.history.length)
historylast=win.history[win.history.length-1];if(val&&val!=historylast){win.history.push(val);if(win.history.length>20){win.history.shift();}}
return send_response('line',win,val,termkey);}
function send_response(type,win,val,val2){if(disabled&&type!='specialresponse')
return false;if(generation<=generation_sent&&!(type=='init'||type=='refresh')){glkote_log('Not sending repeated generation number: '+generation);if(window.__tqLogLine)
window.__tqLogLine('engine drop '+type+' gen='+generation);return false;}
let winid=0;if(win)
winid=win.id;const res={type:type,gen:generation};generation_sent=generation;if(type=='line'){res.window=win.id;res.value=val;if(val2)
res.terminator=val2;}
else if(type=='char'){res.window=win.id;res.value=val;}
else if(type=='hyperlink'){res.window=win.id;res.value=val;}
else if(type=='mouse'){res.window=win.id;res.x=val;res.y=val2;}
else if(type=='external'){res.value=val;}
else if(type=='specialresponse'){res.response=val;res.value=val2;}
else if(type=='debuginput'){res.value=val;}
else if(type=='redraw'){res.window=win.id;}
else if(type=='init'){res.metrics=val;res.support=['timer','graphics','graphicswin','graphicsext','hyperlinks'];}
else if(type=='arrange'){res.metrics=val;}
if(!(type=='init'||type=='refresh'||type=='specialresponse'||type=='debuginput')){for(const win of windowdic.values()){const savepartial=(type!='line'&&type!='char')||(win.id!=winid);if(savepartial&&win.input&&win.input.type=='line'&&win.inputel&&win.inputel.val()){let partial=res.partial;if(!partial){partial={};res.partial=partial;}
partial[win.id]=win.inputel.val();}}}
if(recording){recording_state.input=res;recording_state.timestamp=(new Date().getTime());}
game_interface.accept(res);return true;}
const localization_basemap={glkote_more:'More',glkote_taphere:'Tap here to type',};function localize(key){let val=localization_map[key];if(val)
return val;val=localization_basemap[key];if(val)
return val;return key;}
function get_query_params(){var map={};var qs=location.search.substring(1,location.search.length);if(qs.length){var args=qs.split('&');qs=qs.replace(/\+/g,' ');for(var ix=0;ix<args.length;ix++){var pair=args[ix].split('=');var name=decodeURIComponent(pair[0]);var value=(pair.length==2)?decodeURIComponent(pair[1]):name;map[name]=value;}}
return map;}
function recording_send(arg){recording_state.output=arg;recording_state.outtimestamp=(new Date().getTime());let send=true;if(recording_state.format=='simple'){const input=recording_state.input;const output=recording_state.output;let inputtype=null;if(input)
inputtype=input.type;if(inputtype=='line'||inputtype=='char'){recording_state.input=input.value;}
else if(inputtype=='init'||inputtype=='external'||inputtype=='specialresponse'||!inputtype){recording_state.input='';}
else{send=false;}
if(output.windows){recording_context.bufferwins={};for(let ix=0;ix<output.windows.length;ix++){if(output.windows[ix].type=='buffer')
recording_context.bufferwins[output.windows[ix].id]=true;}}
let buffer='';if(output.content){for(let ix=0;ix<output.content.length;ix++){const content=output.content[ix];if(recording_context.bufferwins&&recording_context.bufferwins[content.id]){if(content.text){for(let jx=0;jx<content.text.length;jx++){const text=content.text[jx];if(!text.append)
buffer=buffer+'\n';if(text.content){for(let kx=0;kx<text.content.length;kx++){const el=text.content[kx];if(jQuery.type(el)=='string'){kx++;buffer=buffer+text.content[kx];}
else{if(el.text)
buffer=buffer+el.text;}}}}}}}}
recording_state.output=buffer;}
if(send)
recording_handler(recording_state);recording_state.input=null;recording_state.output=null;recording_state.timestamp=0;recording_state.outtimestamp=0;}
function recording_standard_handler(state){jQuery.ajax(recording_handler_url,{type:'POST',contentType:'application/json',data:JSON.stringify(state),error:function(jqxhr,textstatus,errorthrown){glkote_log('Transcript recording failed; deactivating. Error '+textstatus+': '+errorthrown);recording=false;}});}
function glkote_force_arrange(){if(!is_inited||disabled||!game_interface)
return false;current_metrics=null;arrange_retries=0;doc_resize_real();return true;}
function evhan_doc_resize(){if(resize_timer!=null){window.clearTimeout(resize_timer);resize_timer=null;}
resize_timer=delay_func(0.20,doc_resize_real);}
function doc_resize_real(){resize_timer=null;if(disabled){resize_timer=delay_func(0.20,doc_resize_real);return;}
const new_metrics=measure_window();if(current_metrics&&metrics_match(new_metrics,current_metrics)){arrange_retries=0;return;}
/* На одно поколение — один ответ: если движок ещё не ответил на прошлый
   ход, arrange теряется, а окна игры остаются от размера с клавиатурой.
   Метрики нужны сразу: ответ движка приходит синхронно и считает по ним
   координаты окон. Если ответ не ушёл — откатываем метрики и повторяем. */
const prev_metrics=current_metrics;current_metrics=new_metrics;
if(send_response('arrange',null,new_metrics)){arrange_retries=0;}
else{current_metrics=prev_metrics;if(arrange_retries<12){arrange_retries++;resize_timer=delay_func(0.25,doc_resize_real);}
else{arrange_retries=0;}}}
function evhan_viewport_resize(){if((visualViewport.scale-1)>0.001){return;}
if(current_viewportheight==visualViewport.height){return;}
current_viewportheight=visualViewport.height;/* В APK клавиатура — оверлей поверх игры (adjustNothing): страницу и окна
   игры не двигаем, иначе игра «уезжает» вверх и теряет размер. */
if(window.AndroidBridge){return;}
if(($(window).height()-current_viewportheight)<40){return;}
const gameport=$('#'+gameport_id,dom_context);const oldheight=gameport.outerHeight();let newtop=($(window).height()-current_viewportheight);if(newtop<orig_gameport_margins.top)
newtop=orig_gameport_margins.top;const newreltop=newtop-orig_gameport_margins.parenttop;const newheight=$(window).height()-(newtop+orig_gameport_margins.bottom);if(oldheight-newheight>=-1&&oldheight-newheight<=1){return;}
gameport.css('top',newreltop+'px');gameport.outerHeight(newheight);window.scrollTo(0,newtop);defer_func(function(){window.scrollTo(0,newtop);});}
function send_window_redraw(winid){const win=windowdic.get(winid);if(!win||win.type!='graphics')
return;send_response('redraw',win,null);}
function evhan_doc_pixelreschange(){const ratio=window.devicePixelRatio||1;if(ratio!=current_devpixelratio){current_devpixelratio=ratio;for(const[winid,win]of windowdic.entries()){if(win.type=='graphics'){const el=$('#'+dom_prefix+'win'+win.id+'_canvas',dom_context);win.scaleratio=current_devpixelratio/win.backpixelratio;const ctx=canvas_get_2dcontext(el);el.attr('width',win.graphwidth*win.scaleratio);el.attr('height',win.graphheight*win.scaleratio);el.css('width',(win.graphwidth+'px'));el.css('height',(win.graphheight+'px'));if(ctx){ctx.setTransform(win.scaleratio,0,0,win.scaleratio,0,0);ctx.fillStyle=win.defcolor;ctx.fillRect(0,0,win.graphwidth,win.graphheight);ctx.fillStyle='#000000';}
win.frameel.css('background-color',win.defcolor);defer_func(function(){send_window_redraw(winid);});}}}}
function evhan_doc_keypress(ev){if(disabled){return;}
let keycode=0;if(ev)keycode=ev.which;if(ev.target.tagName.toUpperCase()=='INPUT'){return;}
if(ev.target.className.indexOf('CanHaveInputFocus')>=0){return;}
if(ev.altKey||ev.metaKey||ev.ctrlKey){return;}
if(windows_paging_count){const win=windowdic.get(last_known_paging);if(win){ev.preventDefault();const frameel=win.frameel;frameel.scrollTop(win.topunseen-current_metrics.buffercharheight);const frameheight=frameel.outerHeight();win.scrolledtoend=frameel.scrollTop()+frameheight+moreprompt_margin>=frameel.get(0).scrollHeight;const realbottom=buffer_last_line_top_offset(win);let newtopunseen=frameel.scrollTop()+frameheight;if(newtopunseen>realbottom)
newtopunseen=realbottom;if(win.topunseen<newtopunseen)
win.topunseen=newtopunseen;if(win.needspaging){if(win.scrolledtoend){win.needspaging=false;const moreel=$('#'+dom_prefix+'win'+win.id+'_moreprompt',dom_context);if(moreel.length)
moreel.remove();readjust_paging_focus(true);}}
return;}}
const win=windowdic.get(last_known_focus);if(!win)
return;if(!win.inputel)
return;win.inputel.focus();if(win.input.type=='line'){if(keycode==13){submit_line_input(win,win.inputel.val(),null);ev.preventDefault();return;}
if(keycode){if(keycode>=32){const val=String.fromCharCode(keycode);win.inputel.val(win.inputel.val()+val);}
ev.preventDefault();return;}}
else{let res=null;if(keycode==13)
res='return';else if(keycode==key_codes.KEY_BACKSPACE)
res='delete';else if(keycode)
res=String.fromCharCode(keycode);if(res){send_response('char',win,res);}
ev.preventDefault();return;}}
function evhan_window_mousedown(ev){const winid=ev.data;const win=windowdic.get(winid);if(!win)
return;if(win.inputel){last_known_focus=win.id;}
if(win.needspaging)
last_known_paging=win.id;else if(win.inputel)
last_known_paging=0;}
function evhan_input_mouse_click(ev){const winid=ev.data;const win=windowdic.get(winid);if(!win)
return;if(ev.button!=0)
return;if(!win.reqmouse)
return;let xpos=0;let ypos=0;if(win.type=='grid'){const lineel=$('#'+dom_prefix+'win'+win.id+'_ln'+0,dom_context);if(lineel.length){const linepos=lineel.offset();xpos=Math.floor((ev.clientX-linepos.left)/current_metrics.gridcharwidth);ypos=Math.floor((ev.clientY-linepos.top)/current_metrics.gridcharheight);}
if(xpos>=win.gridwidth)
xpos=win.gridwidth-1;if(xpos<0)
xpos=0;if(ypos>=win.gridheight)
ypos=win.gridheight-1;if(ypos<0)
ypos=0;}
else if(win.type=='graphics'){const canel=$('#'+dom_prefix+'win'+win.id+'_canvas',dom_context);if(canel.length){const pos=canel.offset();xpos=ev.clientX-pos.left;ypos=ev.clientY-pos.top;}
if(xpos>=win.graphwidth)
xpos=win.graphwidth-1;if(xpos<0)
xpos=0;if(ypos>=win.graphheight)
ypos=win.graphheight-1;if(ypos<0)
ypos=0;}
else{return;}
ev.preventDefault();send_response('mouse',win,xpos,ypos);}
function evhan_input_char_keydown(ev){let keycode=0;if(ev)keycode=ev.keyCode;if(!keycode)return true;let res=null;switch(keycode){case key_codes.KEY_LEFT:res='left';break;case key_codes.KEY_RIGHT:res='right';break;case key_codes.KEY_UP:res='up';break;case key_codes.KEY_DOWN:res='down';break;case key_codes.KEY_BACKSPACE:res='delete';break;case key_codes.KEY_ESC:res='escape';break;case key_codes.KEY_TAB:res='tab';break;case key_codes.KEY_PAGEUP:res='pageup';break;case key_codes.KEY_PAGEDOWN:res='pagedown';break;case key_codes.KEY_HOME:res='home';break;case key_codes.KEY_END:res='end';break;case 112:res='func1';break;case 113:res='func2';break;case 114:res='func3';break;case 115:res='func4';break;case 116:res='func5';break;case 117:res='func6';break;case 118:res='func7';break;case 119:res='func8';break;case 120:res='func9';break;case 121:res='func10';break;case 122:res='func11';break;case 123:res='func12';break;}
if(res){const winid=$(this).data('winid');const win=windowdic.get(winid);if(!win||!win.input)
return true;send_response('char',win,res);return false;}
return true;}
function evhan_input_char_keypress(ev){let keycode=0;if(ev)keycode=ev.which;if(!keycode)return false;let res;if(keycode==13)
res='return';else
res=String.fromCharCode(keycode);const winid=$(this).data('winid');const win=windowdic.get(winid);if(!win||!win.input)
return true;send_response('char',win,res);return false;}
function evhan_input_char_input(ev){const char=ev.target.value[0]
if(char===''||char==null){return false;}
var winid=$(this).data('winid');var win=windowdic.get(winid);if(!win||!win.input){return true;}
ev.target.value=''
send_response('char',win,char);if(char===' '){$(ev.target).trigger('blur').trigger('focus')}
return false;}
function evhan_input_keydown(ev){let keycode=0;if(ev)keycode=ev.keyCode;if(!keycode)return true;if(keycode==key_codes.KEY_UP||keycode==key_codes.KEY_DOWN){const winid=$(this).data('winid');const win=windowdic.get(winid);if(!win||!win.input)
return true;if(keycode==key_codes.KEY_UP&&win.historypos>0){win.historypos-=1;if(win.historypos<win.history.length)
this.value=win.history[win.historypos];else
this.value='';}
if(keycode==key_codes.KEY_DOWN&&win.historypos<win.history.length){win.historypos+=1;if(win.historypos<win.history.length)
this.value=win.history[win.historypos];else
this.value='';}
return false;}
else if(keycode==key_codes.KEY_PAGEDOWN||keycode==key_codes.KEY_PAGEUP||keycode==key_codes.KEY_HOME||keycode==key_codes.KEY_END){const winid=$(this).data('winid');const win=windowdic.get(winid);if(win){const frameel=win.frameel;const frameheight=frameel.outerHeight();let newval=0;if(keycode==key_codes.KEY_PAGEDOWN){newval=frameel.scrollTop()+(frameheight-current_metrics.buffercharheight);}
else if(keycode==key_codes.KEY_PAGEUP){newval=frameel.scrollTop()-(frameheight-current_metrics.buffercharheight);}
else if(keycode==key_codes.KEY_HOME){newval=0;}
else{newval=frameel.get(0).scrollHeight;}
frameel.scrollTop(newval);return false;}}
else if(terminator_key_values[keycode]){const winid=$(this).data('winid');const win=windowdic.get(winid);if(!win||!win.input)
return true;if(win.terminators[terminator_key_values[keycode]]){submit_line_input(win,win.inputel.val(),terminator_key_values[keycode]);return false;}}
return true;}
function evhan_input_keypress(ev){let keycode=0;if(ev)keycode=ev.which;if(!keycode)return true;if(keycode==13){const winid=$(this).data('winid');const win=windowdic.get(winid);if(!win||!win.input)
return true;submit_line_input(win,this.value,null);return false;}
return true;}
function evhan_input_focus(ev){const winid=ev.data;const win=windowdic.get(winid);if(!win)
return;last_known_focus=winid;last_known_paging=winid;}
function evhan_window_scroll(ev){const winid=ev.data;const win=windowdic.get(winid);if(!win)
return;const frameel=win.frameel;const frameheight=frameel.outerHeight();win.scrolledtoend=frameel.scrollTop()+frameheight+moreprompt_margin>=frameel.get(0).scrollHeight;if(!win.needspaging)
return;const realbottom=buffer_last_line_top_offset(win);let newtopunseen=frameel.scrollTop()+frameheight;if(newtopunseen>realbottom)
newtopunseen=realbottom;if(win.topunseen<newtopunseen)
win.topunseen=newtopunseen;if(win.scrolledtoend){win.needspaging=false;const moreel=$('#'+dom_prefix+'win'+win.id+'_moreprompt',dom_context);if(moreel.length)
moreel.remove();readjust_paging_focus(true);return;}}
function window_scroll_to_bottom(win){const frameel=win.frameel;const frameheight=frameel.outerHeight();frameel.scrollTop(frameel.get(0).scrollHeight-frameheight);win.scrolledtoend=true;const realbottom=buffer_last_line_top_offset(win);let newtopunseen=frameel.scrollTop()+frameheight;if(newtopunseen>realbottom)
newtopunseen=realbottom;if(win.topunseen<newtopunseen)
win.topunseen=newtopunseen;if(win.needspaging){if(frameel.scrollTop()+frameheight+moreprompt_margin>=frameel.get(0).scrollHeight){win.needspaging=false;const moreel=$('#'+dom_prefix+'win'+win.id+'_moreprompt',dom_context);if(moreel.length)
moreel.remove();readjust_paging_focus(true);}}}
function build_evhan_hyperlink(winid,linkval){return function(){const win=windowdic.get(winid);if(!win)
return false;if(!win.reqhyperlink)
return false;send_response('hyperlink',win,linkval);return false;};}
function evhan_timer_event(){if((!request_timer)||(!request_timer_interval)){return;}
request_timer=window.setTimeout(evhan_timer_event,request_timer_interval);if(disabled){return;}
send_response('timer');}
function evhan_debug_command(cmd){send_response('debuginput',null,cmd);}
var api={classname:'GlkOte',version:'2.3.7',init:glkote_init,inited:glkote_inited,forcerearrange:glkote_force_arrange,update:glkote_update,extevent:glkote_extevent,getinterface:glkote_get_interface,getlibrary:glkote_get_library,getdomid:glkote_get_dom_id,getdomcontext:glkote_get_dom_context,setdomcontext:glkote_set_dom_context,save_allstate:glkote_save_allstate,log:glkote_log,warning:glkote_warning,error:glkote_error};window.__tqGlkOte=api;return api;};var GlkOte=new GlkOteClass();try{exports.GlkOte=GlkOte;exports.GlkOteClass=GlkOteClass;}catch(ex){};'use strict';var DialogClass=function(){var GlkOte=null;var dialog_el_id='dialog';let localization_map={};var is_open=false;var dialog_callback=null;var will_save;var confirming;var editing;var editing_dirent;var cur_usage;var cur_usage_name;var cur_usage_names;var cur_gameid;var cur_filelist;function dialog_init(iface){if(iface&&iface.dom_prefix){dialog_el_id=iface.dom_prefix;}
if(iface&&iface.localize){localization_map=iface.localize;}
if(iface&&iface.GlkOte){GlkOte=iface.GlkOte;}
if(!GlkOte){GlkOte=window.GlkOte;}
if(!GlkOte){throw new Error('Dialog: no GlkOte interface!');}}
function dialog_inited(){return(GlkOte!=null);}
function dialog_get_library(val){switch(val){case'GlkOte':return GlkOte;}
return null;}
function dialog_open(tosave,usage,gameid,callback){if(is_open)
throw new Error('Dialog: dialog box is already open.');if(!Storage)
throw new Error('Dialog: no storage API is available.');dialog_callback=callback;will_save=tosave;confirming=false;editing=false;editing_dirent=null;cur_usage=usage;cur_gameid=gameid;cur_usage_name=label_for_usage(cur_usage);cur_usage_names=label_for_usage(cur_usage,true);var root_el_id='windowport';if(window.GlkOte)
root_el_id=GlkOte.getdomid('windowport');var rootel=$('#'+root_el_id);if(!rootel.length)
throw new Error('Dialog: unable to find root element #'+root_el_id+'.');var screen=$('#'+dialog_el_id+'_screen');if(!screen.length){screen=$('<div>',{id:dialog_el_id+'_screen',class:'DialogScreen'});rootel.append(screen);}
var frame=$('#'+dialog_el_id+'_frame');if(!frame.length){frame=$('<div>',{id:dialog_el_id+'_frame',class:'DialogFrame'});rootel.append(frame);}
var dia=$('#'+dialog_el_id);if(dia.length)
dia.remove();dia=$('<div>',{id:dialog_el_id,class:'Dialog'});var form,el,row;form=$('<form>');form.on('submit',(will_save?evhan_accept_save_button:evhan_accept_load_button));dia.append(form);row=$('<div>',{'class':'DiaButtonsFloat'});el=$('<button>',{id:dialog_el_id+'_edit',type:'button'});el.text(localize('dialog_edit'));el.on('click',evhan_edit_button);row.append(el);form.append(row);row=$('<div>',{id:dialog_el_id+'_cap','class':'DiaCaption'});row.text('XXX');form.append(row);if(will_save){row=$('<div>',{id:dialog_el_id+'_input','class':'DiaInput'});form.append(row);el=$('<input>',{id:dialog_el_id+'_infield',type:'text',name:'filename'});row.append(el);row=$('<div>',{id:dialog_el_id+'_warning','class':'DiaWarning'});row.text(localize('dialog_cookiewarning'));form.append(row);}
row=$('<div>',{id:dialog_el_id+'_body','class':'DiaBody'});form.append(row);row=$('<div>',{id:dialog_el_id+'_cap2','class':'DiaCaption'});row.hide();form.append(row);row=$('<div>',{id:dialog_el_id+'_buttonrow','class':'DiaButtons'});{el=$('<button>',{id:dialog_el_id+'_cancel',type:'button'});el.text(localize('dialog_cancel'));el.on('click',evhan_cancel_button);row.append(el);el=$('<button>',{id:dialog_el_id+'_delete',type:'button'});el.text(localize('dialog_delete'));el.on('click',evhan_delete_button);el.hide();row.append(el);el=$('<button>',{id:dialog_el_id+'_display',type:'button'});el.text(localize('dialog_display'));el.on('click',evhan_display_button);el.hide();row.append(el);el=$('<button>',{id:dialog_el_id+'_accept',type:'submit'});el.text(will_save?localize('dialog_save'):localize('dialog_load'));el.on('click',(will_save?evhan_accept_save_button:evhan_accept_load_button));row.append(el);}
form.append(row);frame.append(dia);is_open=true;evhan_storage_changed();var focusfunc;if(will_save){focusfunc=function(){var el=$('#'+dialog_el_id+'_infield');if(el.length)
el.focus();};}
else{focusfunc=function(){var el=$('#'+dialog_el_id+'_select');if(el.length)
el.focus();};}
defer_func(focusfunc);}
function dialog_close(){var dia=$('#'+dialog_el_id);if(dia.length)
dia.remove();var frame=$('#'+dialog_el_id+'_frame');if(frame.length)
frame.remove();var screen=$('#'+dialog_el_id+'_screen');if(screen.length)
screen.remove();is_open=false;dialog_callback=null;cur_filelist=null;editing=false;editing_dirent=null;}
function set_caption(msg,isupper){var elid=(isupper?dialog_el_id+'_cap':dialog_el_id+'_cap2');var el=$('#'+elid);if(!el.length)
return;if(!msg){el.hide();}
else{el.text(msg);el.show();}}
function label_for_usage(val,plural){if(!plural)
return localize('dialog_usage_'+val);else
return localize('dialog_usagepl_'+val);}
function usage_is_textual(val){return(val=='transcript'||val=='command');}
function defer_func(func)
{return window.setTimeout(func,0.01*1000);}
function evhan_select_change(){if(!is_open)
return false;if(confirming)
return false;var selel=$('#'+dialog_el_id+'_select');if(!selel.length)
return false;var pos=selel.prop('selectedIndex');if(!cur_filelist||pos<0||pos>=cur_filelist.length)
return false;var file=cur_filelist[pos];var fel=$('#'+dialog_el_id+'_infield');if(!fel.length)
return false;fel.val(file.dirent.filename);return false;}
function evhan_select_change_editing(){if(!is_open)
return false;if(!editing||editing_dirent)
return false;var butel=$('#'+dialog_el_id+'_delete');butel.prop('disabled',true);butel=$('#'+dialog_el_id+'_display');butel.prop('disabled',true);var selel=$('#'+dialog_el_id+'_select');if(!selel.length)
return false;var pos=selel.prop('selectedIndex');if(!cur_filelist||pos<0||pos>=cur_filelist.length)
return false;var file=cur_filelist[pos];if(!file||!file.dirent||!file_ref_exists(file.dirent))
return false;butel=$('#'+dialog_el_id+'_delete');butel.prop('disabled',false);butel=$('#'+dialog_el_id+'_display');butel.prop('disabled',false);}
function evhan_accept_load_button(ev){ev.preventDefault();if(!is_open)
return false;if(editing)
return false;var selel=$('#'+dialog_el_id+'_select');if(!selel.length)
return false;var pos=selel.prop('selectedIndex');if(!cur_filelist||pos<0||pos>=cur_filelist.length)
return false;var file=cur_filelist[pos];if(!file||!file.dirent||!file_ref_exists(file.dirent))
return false;var callback=dialog_callback;dialog_close();if(callback)
callback(file.dirent);return false;}
function evhan_accept_save_button(ev){ev.preventDefault();if(!is_open)
return false;if(editing)
return false;var fel=$('#'+dialog_el_id+'_infield');if(!fel.length)
return false;var filename=fel.val();filename=jQuery.trim(filename);if(!filename.length)
return false;var dirent=file_construct_ref(filename,cur_usage,cur_gameid);if(file_ref_exists(dirent)&&!confirming){confirming=true;let val=localize('dialog_confirmreplace');set_caption(val.replace('%1',cur_usage_name).replace('%2',dirent.filename),false);fel.prop('disabled',true);var butel=$('#'+dialog_el_id+'_accept');butel.text(localize('dialog_replace'));return false;}
var callback=dialog_callback;dialog_close();if(callback)
callback(dirent);return false;}
function evhan_edit_button(ev){ev.preventDefault();if(!is_open)
return false;if(!editing){editing=true;editing_dirent=null;if(confirming){confirming=false;set_caption(null,false);var fel=$('#'+dialog_el_id+'_infield');fel.prop('disabled',false);var butel=$('#'+dialog_el_id+'_accept');butel.prop('disabled',false);butel.text(localize('dialog_save'));}
var fel=$('#'+dialog_el_id+'_input');if(fel.length){fel.hide();}
var butel=$('#'+dialog_el_id+'_edit');butel.text(localize('dialog_done'));butel=$('#'+dialog_el_id+'_delete');butel.show();butel=$('#'+dialog_el_id+'_display');butel.show();butel=$('#'+dialog_el_id+'_accept');butel.hide();evhan_storage_changed();return false;}
else if(!editing_dirent){editing=false;editing_dirent=null;var fel=$('#'+dialog_el_id+'_input');if(fel.length){fel.show();}
var butel=$('#'+dialog_el_id+'_edit');butel.text(localize('dialog_edit'));butel=$('#'+dialog_el_id+'_delete');butel.hide();butel=$('#'+dialog_el_id+'_display');butel.hide();butel=$('#'+dialog_el_id+'_accept');butel.show();evhan_storage_changed();return false;}
else{editing=true;editing_dirent=null;$('#'+dialog_el_id+'_buttonrow').show();var butel=$('#'+dialog_el_id+'_edit');butel.text(localize('dialog_done'));evhan_storage_changed();return false;}}
function evhan_delete_button(ev){ev.preventDefault();if(!is_open)
return false;if(!editing||editing_dirent)
return false;var selel=$('#'+dialog_el_id+'_select');if(!selel.length)
return false;var pos=selel.prop('selectedIndex');if(!cur_filelist||pos<0||pos>=cur_filelist.length)
return false;var file=cur_filelist[pos];if(!file||!file.dirent)
return false;file_remove_ref(file.dirent);evhan_storage_changed();return false;}
function evhan_display_button(ev){ev.preventDefault();if(!is_open)
return false;if(!editing||editing_dirent)
return false;var selel=$('#'+dialog_el_id+'_select');if(!selel.length)
return false;var pos=selel.prop('selectedIndex');if(!cur_filelist||pos<0||pos>=cur_filelist.length)
return false;var file=cur_filelist[pos];if(!file||!file.dirent||!file_ref_exists(file.dirent))
return false;$('#'+dialog_el_id+'_buttonrow').hide();var butel=$('#'+dialog_el_id+'_edit');butel.text(localize('dialog_close'));editing_dirent=file.dirent;evhan_storage_changed();return false;}
function evhan_cancel_button(ev){ev.preventDefault();if(!is_open)
return false;if(confirming){confirming=false;set_caption(null,false);var fel=$('#'+dialog_el_id+'_infield');fel.prop('disabled',false);var butel=$('#'+dialog_el_id+'_accept');butel.prop('disabled',false);butel.text(localize('dialog_save'));return false;}
var callback=dialog_callback;dialog_close();if(callback)
callback(null);return false;}
function evhan_storage_changed(ev){if(!is_open)
return false;var el,bodyel,butel,ls,lastusage;var changedkey=null;if(ev)
changedkey=ev.key;bodyel=$('#'+dialog_el_id+'_body');if(!bodyel.length)
return false;if(editing&&editing_dirent){if(!file_ref_exists(editing_dirent)){editing_dirent=null;$('#'+dialog_el_id+'_buttonrow').show();butel=$('#'+dialog_el_id+'_edit');butel.text(localize('dialog_done'));}}
if(editing&&editing_dirent){bodyel.empty();var dat=file_read(editing_dirent);dat=String.fromCharCode.apply(this,dat);if(usage_is_textual(editing_dirent.usage)){var textel=$('<pre>',{'class':'DiaDisplayText'});textel.text(dat);bodyel.append(textel);set_caption(localize('dialog_displayingcontents'),true);}
else{var b64dat=window.btoa(dat);var linkel=$('<a>',{'href':'data:application/octet-stream;base64,'+b64dat,'target':'_blank','download':'data'});linkel.text(editing_dirent.filename);bodyel.append(linkel);set_caption(localize('dialog_usesaveas'),true);}
return false;}
if(editing){ls=files_list(null,cur_gameid);if(cur_gameid!=''){ls=ls.concat(files_list(null,''));}
ls.sort(function(f1,f2){if(f1.dirent.usage<f2.dirent.usage)
return-1;else if(f1.dirent.usage>f2.dirent.usage)
return 1;return f2.modified.getTime()-f1.modified.getTime();});if(ls.length==0){bodyel.empty();butel=$('#'+dialog_el_id+'_delete');butel.prop('disabled',true);butel=$('#'+dialog_el_id+'_display');butel.prop('disabled',true);set_caption(localize('dialog_nostoredfiles'),true);return false;}
var ix,file;cur_filelist=[];lastusage='';for(ix=0;ix<ls.length;ix++){file=ls[ix];if(file.dirent.usage!=lastusage){lastusage=file.dirent.usage;cur_filelist.push({label:lastusage});}
cur_filelist.push(file);}
ls=cur_filelist;bodyel.empty();var selel=$('<select>',{id:dialog_el_id+'_select',name:'files'});selel.prop('size','5');var datestr;var anyselected=false;for(ix=0;ix<ls.length;ix++){file=ls[ix];if(!file.dirent){el=$('<option>',{name:'f'+ix});el.prop('disabled',true);el.text('-- '+label_for_usage(file.label,true)+' --');selel.append(el);continue;}
el=$('<option>',{name:'f'+ix});if(!anyselected){anyselected=true;el.selected=true;}
datestr=format_date(file.modified);el.text(file.dirent.filename+' -- '+datestr);selel.append(el);}
bodyel.append(selel);selel.on('change',evhan_select_change_editing);evhan_select_change_editing();set_caption(localize('dialog_allvisible'),true);return false;}
ls=files_list(cur_usage,cur_gameid);ls.sort(function(f1,f2){return f2.modified.getTime()-f1.modified.getTime();});cur_filelist=ls;if(ls.length==0){bodyel.empty();}
else{bodyel.empty();var selel=$('<select>',{id:dialog_el_id+'_select',name:'files'});selel.prop('size','5');var ix,file,datestr;for(ix=0;ix<ls.length;ix++){file=ls[ix];el=$('<option>',{name:'f'+ix});if(ix==0)
el.selected=true;datestr=format_date(file.modified);el.text(file.dirent.filename+' -- '+datestr);selel.append(el);}
bodyel.append(selel);if(will_save)
selel.on('change',evhan_select_change);}
if(will_save){let val=localize('dialog_namethis');set_caption(val.replace('%1',cur_usage_name),true);el=$('#'+dialog_el_id+'_accept');el.prop('disabled',false);}
else{if(ls.length==0){set_caption(localize('dialog_nousagefiles').replace('%1',cur_usage_names),true);el=$('#'+dialog_el_id+'_accept');el.prop('disabled',true);}
else{set_caption(localize('dialog_selectafile').replace('%1',cur_usage_name),true);el=$('#'+dialog_el_id+'_accept');el.prop('disabled',false);}}}
function file_clean_fixed_name(filename,usage){return filename;}
function file_construct_ref(filename,usage,gameid){if(!filename)
filename='';if(!usage)
usage='';if(!gameid)
gameid='';var key=usage+':'+gameid+':'+filename;var ref={dirent:'dirent:'+key,content:'content:'+key,filename:filename,usage:usage,gameid:gameid};return ref;}
function file_construct_temp_ref(usage){var timestamp=new Date().getTime();var filename="_temp_"+timestamp+"_"+Math.random();filename=filename.replace('.','');return file_construct_ref(filename,usage);}
function file_decode_ref(dirkey){if(dirkey.slice(0,7)!='dirent:')
return null;var oldpos=7;var pos=dirkey.indexOf(':',oldpos);if(pos<0)
return null;var usage=dirkey.slice(oldpos,pos);oldpos=pos+1;pos=dirkey.indexOf(':',oldpos);if(pos<0)
return null;var gameid=dirkey.slice(oldpos,pos);oldpos=pos+1;var filename=dirkey.slice(oldpos);var conkey='cont'+dirkey.slice(3);var ref={dirent:dirkey,content:conkey,filename:filename,usage:usage,gameid:gameid};return ref;}
function file_load_dirent(dirent){if(typeof(dirent)!='object'){dirent=file_decode_ref(dirent);if(!dirent)
return null;}
var statstring=Storage.getItem(dirent.dirent);if(!statstring)
return null;var file={dirent:dirent};var ix,pos,key,val;var ls=statstring.toString().split(',');for(ix=0;ix<ls.length;ix++){val=ls[ix];pos=val.indexOf(':');if(pos<0)
continue;key=val.slice(0,pos);val=val.slice(pos+1);switch(key){case'created':file.created=new Date(Number(val));break;case'modified':file.modified=new Date(Number(val));break;}}
return file;}
function file_ref_exists(ref){var statstring=Storage.getItem(ref.dirent);if(!statstring)
return false;else
return true;}
function file_remove_ref(ref){Storage.removeItem(ref.dirent);Storage.removeItem(ref.content);}
function file_write(dirent,content,israw){var val,ls;var err1,err2;var file=file_load_dirent(dirent);if(!file){file={dirent:dirent,created:new Date()};}
file.modified=new Date();if(!israw)
content=JSON.stringify(content);ls=[];if(file.created)
ls.push('created:'+file.created.getTime());if(file.modified)
ls.push('modified:'+file.modified.getTime());val=ls.join(',');err1=Storage.setItem(file.dirent.dirent,val);err2=Storage.setItem(file.dirent.content,content);if(err1||err2)
return false;return true;}
function file_read(dirent,israw){var file=file_load_dirent(dirent);if(!file)
return null;var content=Storage.getItem(dirent.content);if(content==null)
return null;content=content.toString();if(content.slice(0,6)==='QPB64:'){var bin=atob(content.slice(6));var arr=new Array(bin.length);for(var qi=0;qi<bin.length;qi++)arr[qi]=bin.charCodeAt(qi);if(israw)
return bin;return arr;}if(!content){if(israw)
return'';else
return[];}
if(israw)
return content;else
return JSON.parse(content);}
function file_notimplemented(){throw new Error('streaming function not implemented in Dialog');}
function file_ref_matches(ref,usage,gameid){if(usage!=null){if(ref.usage!=usage)
return false;}
if(gameid!=null){if(ref.gameid!=gameid)
return false;}
return true;}
function files_list(usage,gameid){var ix;var ls=[];if(!Storage)
return ls;var keyls=Storage.getKeys();for(ix=0;ix<keyls.length;ix++){var key=keyls[ix];if(!key)
continue;var dirent=file_decode_ref(key.toString());if(!dirent)
continue;if(!file_ref_matches(dirent,usage,gameid))
continue;var file=file_load_dirent(dirent);ls.push(file);}
return ls;}
const localization_basemap={dialog_cancel:'Cancel',dialog_close:'Close',dialog_done:'Done',dialog_edit:'Edit',dialog_delete:'Delete',dialog_display:'Display',dialog_load:'Load',dialog_replace:'Replace',dialog_save:'Save',dialog_namethis:'Name this %1.',dialog_confirmreplace:'You already have a %1 "%2". Do you want to replace it?',dialog_cookiewarning:'Warning: data may be erased by clearing cookies or browser privacy policies.',dialog_allvisible:'All stored files are now visible. You may delete them, and display files containing text. Press Done when finished.',dialog_displayingcontents:'Displaying file contents...',dialog_usesaveas:'Use "Save As" option in your browser to download this link.',dialog_nostoredfiles:'You have no stored files. Press Done to continue.',dialog_nousagefiles:'You have no %1 for this game.',dialog_selectafile:'Select a %1 to load.',dialog_usage_data:'data file',dialog_usage_save:'save file',dialog_usage_transcript:'transcript',dialog_usage_command:'command script',dialog_usage_default:'file',dialog_usagepl_data:'data files',dialog_usagepl_save:'save files',dialog_usagepl_transcript:'transcripts',dialog_usagepl_command:'command scripts',dialog_usagepl_default:'files',};function localize(key){let val=localization_map[key];if(val)
return val;val=localization_basemap[key];if(val)
return val;return key;}
function format_date(date){if(!date)
return'???';var day=(date.getMonth()+1)+'/'+date.getDate();var time=date.getHours()+':'+(date.getMinutes()<10?'0':'')+date.getMinutes();return day+' '+time;}
function autosave_write(signature,snapshot){var key='autosave:'+signature;if(!snapshot){Storage.removeItem(key);}
else{Storage.setItem(key,JSON.stringify(snapshot));}}
function autosave_read(signature){var key='autosave:'+signature;var val=Storage.getItem(key);if(val){try{return JSON.parse(val);}
catch(ex){}}
return null;}
var Storage=null;try{var htmlLocalStorage=null;if(window.localStorage!=null){htmlLocalStorage=window.localStorage;}
else if(window.globalStorage!=null){htmlLocalStorage=window.globalStorage[location.hostname];}
if(htmlLocalStorage){try{htmlLocalStorage.setItem('_dialogtest','xyzzy');if(htmlLocalStorage.getItem('_dialogtest')!='xyzzy')
throw new Error('localStorage test did not match');htmlLocalStorage.removeItem('_dialogtest');Storage={getItem:function(key){try{return htmlLocalStorage.getItem(key);}
catch(ex){return null;}},removeItem:function(key){try{htmlLocalStorage.removeItem(key);}
catch(ex){}},setItem:function(key,val){try{htmlLocalStorage.setItem(key,val);}
catch(ex){GlkOte.log('Dialog: localStorage failed! '+ex);return true;}},getKeys:function(){var ls=[];for(var ix=0;ix<htmlLocalStorage.length;ix++)
ls.push(htmlLocalStorage.key(ix));return ls;}};}
catch(ex){GlkOte.log('Dialog: localStorage not available: '+ex);GlkOte.log('Dialog: falling back to window memory');}}}
catch(ex){}
if(Storage==null){Storage={data:{},keys:[],getItem:function(key){return Storage.data[key];},setItem:function(key,val){if(Storage.keys.indexOf(key)<0){Storage.keys.push(key);}
Storage.data[key]=val;},removeItem:function(key){var pos=Storage.keys.indexOf(key);if(pos>=0){Storage.keys.splice(pos,1);delete Storage.data[key];}},getKeys:function(){return Storage.keys.slice(0);}}}
$(window).on('storage',evhan_storage_changed);return{classname:'Dialog',version:'2.3.7',streaming:false,init:dialog_init,inited:dialog_inited,getlibrary:dialog_get_library,open:dialog_open,file_clean_fixed_name:file_clean_fixed_name,file_construct_ref:file_construct_ref,file_construct_temp_ref:file_construct_temp_ref,file_ref_exists:file_ref_exists,file_remove_ref:file_remove_ref,file_write:file_write,file_read:file_read,file_fopen:file_notimplemented,autosave_write:autosave_write,autosave_read:autosave_read};};var Dialog=new DialogClass();try{exports.Dialog=Dialog;exports.DialogClass=DialogClass;}catch(ex){};'use strict';

(() => {

  /* Эмуляция import.meta.url: классический скрипт его не знает. Ядро кладёт
     адрес загруженного движка в window.__tqEngineFile, и tads.wasm берётся
     рядом с ним. */
  function __tqEngineBaseUrl() {
    try {
      if (globalThis.__tqEngineFile) return new URL(globalThis.__tqEngineFile, location.href).href;
      return new URL('engines/tads.js', location.href).href;
    } catch (e) {
      return 'engines/tads.js';
    }
  }
  // tads.js
  async function Module(moduleArg = {}) {
    var moduleRtn;
    var Module = moduleArg;
    var ENVIRONMENT_IS_WEB = !!globalThis.window;
    var ENVIRONMENT_IS_WORKER = !!globalThis.WorkerGlobalScope;
    var ENVIRONMENT_IS_NODE = globalThis.process?.versions?.node && globalThis.process?.type != "renderer";
    if (ENVIRONMENT_IS_NODE) {
      const { createRequire } = await import("node:module");
      var require2 = createRequire(__tqEngineBaseUrl());
    }
    let Dialog;
    let GlkOte;
    let glkote_event_data;
    let glkote_event_ready = () => {};
    Module["start"] = function(options) {
      Dialog = options.Dialog;
      if (!Dialog.async) {
        throw new Error("Emglken requires an async Dialog library");
      }
      GlkOte = options.GlkOte;
      options.accept = accept;
      callMain(options.arguments);
      GlkOte.init(options);
    };
    function accept(data) {
      if (glkote_event_data) {
        console.warn("Already have GlkOte event when next event arrives");
      }
      glkote_event_data = data;
      glkote_event_ready();
    }
    Module["locateFile"] = function(filename) {
      try {
        return new URL(filename, __tqEngineBaseUrl()).href;
      } catch {
        return filename;
      }
    };
    var arguments_ = [];
    var thisProgram = "./this.program";
    var quit_ = (status, toThrow) => {
      throw toThrow;
    };
    var _scriptName = __tqEngineBaseUrl();
    var scriptDirectory = "";
    function locateFile(path) {
      if (Module["locateFile"]) {
        return Module["locateFile"](path, scriptDirectory);
      }
      return scriptDirectory + path;
    }
    var readAsync, readBinary;
    if (ENVIRONMENT_IS_NODE) {
      var fs = require2("node:fs");
      if (_scriptName.startsWith("file:")) {
        scriptDirectory = require2("node:path").dirname(require2("node:url").fileURLToPath(_scriptName)) + "/";
      }
      readBinary = (filename) => {
        filename = isFileURI(filename) ? new URL(filename) : filename;
        var ret = fs.readFileSync(filename);
        return ret;
      };
      readAsync = async (filename, binary = true) => {
        filename = isFileURI(filename) ? new URL(filename) : filename;
        var ret = fs.readFileSync(filename, binary ? undefined : "utf8");
        return ret;
      };
      if (process.argv.length > 1) {
        thisProgram = process.argv[1].replace(/\\/g, "/");
      }
      arguments_ = process.argv.slice(2);
      quit_ = (status, toThrow) => {
        process.exitCode = status;
        throw toThrow;
      };
    } else if (ENVIRONMENT_IS_WEB || ENVIRONMENT_IS_WORKER) {
      try {
        scriptDirectory = new URL(".", _scriptName).href;
      } catch {}
      {
        readAsync = async (url) => {
          var response = await fetch(url, {
            credentials: "same-origin"
          });
          if (response.ok) {
            return response.arrayBuffer();
          }
          throw new Error(response.status + " : " + response.url);
        };
      }
    }
    var out = console.log.bind(console);
    var err = console.error.bind(console);
    var wasmBinary;
    var ABORT = false;
    var EXITSTATUS;
    var isFileURI = (filename) => filename.startsWith("file://");

    class EmscriptenEH {
    }

    class EmscriptenSjLj extends EmscriptenEH {
    }
    var readyPromiseResolve, readyPromiseReject;
    var runtimeInitialized = false;
    var runtimeExited = false;
    function updateMemoryViews() {
      var b = wasmMemory.buffer;
      HEAP8 = new Int8Array(b);
      HEAP16 = new Int16Array(b);
      HEAPU8 = new Uint8Array(b);
      HEAPU16 = new Uint16Array(b);
      HEAP32 = new Int32Array(b);
      HEAPU32 = new Uint32Array(b);
      HEAPF32 = new Float32Array(b);
      HEAPF64 = new Float64Array(b);
      HEAP64 = new BigInt64Array(b);
      HEAPU64 = new BigUint64Array(b);
    }
    function preRun() {}
    function initRuntime() {
      runtimeInitialized = true;
      wasmExports["qa"]();
    }
    function preMain() {}
    function exitRuntime() {
      ___funcs_on_exit();
      flush_NO_FILESYSTEM();
      runtimeExited = true;
    }
    function postRun() {}
    function abort(what) {
      what = `Aborted(${what})`;
      err(what);
      ABORT = true;
      what += ". Build with -sASSERTIONS for more info.";
      var e = new WebAssembly.RuntimeError(what);
      readyPromiseReject?.(e);
      throw e;
    }
    var wasmBinaryFile;
    function findWasmBinary() {
      if (Module["locateFile"]) {
        return locateFile("tads.wasm");
      }
      return new URL("tads.wasm", __tqEngineBaseUrl()).href;
    }
    function getBinarySync(file) {
      if (file == wasmBinaryFile && wasmBinary) {
        return new Uint8Array(wasmBinary);
      }
      if (readBinary) {
        return readBinary(file);
      }
      throw "both async and sync fetching of the wasm failed";
    }
    async function getWasmBinary(binaryFile) {
      if (!wasmBinary) {
        try {
          var response = await readAsync(binaryFile);
          return new Uint8Array(response);
        } catch {}
      }
      return getBinarySync(binaryFile);
    }
    async function instantiateArrayBuffer(binaryFile, imports) {
      try {
        var binary = await getWasmBinary(binaryFile);
        var instance = await WebAssembly.instantiate(binary, imports);
        return instance;
      } catch (reason) {
        err(`failed to asynchronously prepare wasm: ${reason}`);
        abort(reason);
      }
    }
    async function instantiateAsync(binary, binaryFile, imports) {
      if (!binary && !ENVIRONMENT_IS_NODE) {
        try {
          var response = fetch(binaryFile, {
            credentials: "same-origin"
          });
          var instantiationResult = await WebAssembly.instantiateStreaming(response, imports);
          return instantiationResult;
        } catch (reason) {
          err(`wasm streaming compile failed: ${reason}`);
          err("falling back to ArrayBuffer instantiation");
        }
      }
      return instantiateArrayBuffer(binaryFile, imports);
    }
    function getWasmImports() {
      var imports = {
        a: wasmImports
      };
      return imports;
    }
    async function createWasm() {
      function receiveInstance(instance, module) {
        wasmExports = instance.exports;
        wasmExports = Asyncify.instrumentWasmExports(wasmExports);
        assignWasmExports(wasmExports);
        updateMemoryViews();
        return wasmExports;
      }
      function receiveInstantiationResult(result) {
        return receiveInstance(result["instance"]);
      }
      var info = getWasmImports();
      wasmBinaryFile ??= findWasmBinary();
      var result = await instantiateAsync(wasmBinary, wasmBinaryFile, info);
      var exports = receiveInstantiationResult(result);
      return exports;
    }

    class ExitStatus {
      name = "ExitStatus";
      constructor(status) {
        this.message = `Program terminated with exit(${status})`;
        this.status = status;
      }
    }
    var HEAP16;
    var HEAP32;
    var HEAP64;
    var HEAP8;
    var HEAPF32;
    var HEAPF64;
    var HEAPU16;
    var HEAPU32;
    var HEAPU64;
    var HEAPU8;
    var dynCalls = {};
    var stackRestore = (val) => __emscripten_stack_restore(val);
    var stackSave = () => _emscripten_stack_get_current();
    var ___call_sighandler = (fp, sig) => ((a1) => dynCall_vi(fp, a1))(sig);
    var UTF8Decoder = new TextDecoder;
    var findStringEnd = (heapOrArray, idx, maxBytesToRead, ignoreNul) => {
      var maxIdx = idx + maxBytesToRead;
      if (ignoreNul)
        return maxIdx;
      while (heapOrArray[idx] && !(idx >= maxIdx))
        ++idx;
      return idx;
    };
    var UTF8ToString = (ptr, maxBytesToRead, ignoreNul) => {
      if (!ptr)
        return "";
      var end = findStringEnd(HEAPU8, ptr, maxBytesToRead, ignoreNul);
      return UTF8Decoder.decode(HEAPU8.subarray(ptr, end));
    };
    var SYSCALLS = {
      varargs: undefined,
      getStr(ptr) {
        var ret = UTF8ToString(ptr);
        return ret;
      }
    };
    function ___syscall_fcntl64(fd, cmd, varargs) {
      SYSCALLS.varargs = varargs;
      return 0;
    }
    var ___syscall_getcwd = (buf, size) => {};
    var ___syscall_getdents64 = (fd, dirp, count) => {};
    function ___syscall_ioctl(fd, op, varargs) {
      SYSCALLS.varargs = varargs;
      return 0;
    }
    var ___syscall_lstat64 = (path, buf) => {};
    var ___syscall_mkdirat = (dirfd, path, mode) => {};
    var ___syscall_newfstatat = (dirfd, path, buf, flags) => {};
    function ___syscall_openat(dirfd, path, flags, varargs) {
      SYSCALLS.varargs = varargs;
    }
    var ___syscall_readlinkat = (dirfd, path, buf, bufsize) => {};
    var ___syscall_rmdir = (path) => {};
    var ___syscall_stat64 = (path, buf) => {};
    var __abort_js = () => abort("");
    var runtimeKeepaliveCounter = 0;
    var __emscripten_runtime_keepalive_clear = () => {
      runtimeKeepaliveCounter = 0;
    };
    var __emscripten_throw_longjmp = () => {
      throw new EmscriptenSjLj;
    };
    var INT53_MAX = 9007199254740992;
    var INT53_MIN = -9007199254740992;
    var bigintToI53Checked = (num) => num < INT53_MIN || num > INT53_MAX ? NaN : Number(num);
    function __gmtime_js(time, tmPtr) {
      time = bigintToI53Checked(time);
      var date = new Date(time * 1000);
      HEAP32[tmPtr >> 2] = date.getUTCSeconds();
      HEAP32[tmPtr + 4 >> 2] = date.getUTCMinutes();
      HEAP32[tmPtr + 8 >> 2] = date.getUTCHours();
      HEAP32[tmPtr + 12 >> 2] = date.getUTCDate();
      HEAP32[tmPtr + 16 >> 2] = date.getUTCMonth();
      HEAP32[tmPtr + 20 >> 2] = date.getUTCFullYear() - 1900;
      HEAP32[tmPtr + 24 >> 2] = date.getUTCDay();
      var start = Date.UTC(date.getUTCFullYear(), 0, 1, 0, 0, 0, 0);
      var yday = (date.getTime() - start) / 86400000 | 0;
      HEAP32[tmPtr + 28 >> 2] = yday;
    }
    var isLeapYear = (year) => year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0);
    var MONTH_DAYS_LEAP_CUMULATIVE = [0, 31, 60, 91, 121, 152, 182, 213, 244, 274, 305, 335];
    var MONTH_DAYS_REGULAR_CUMULATIVE = [0, 31, 59, 90, 120, 151, 181, 212, 243, 273, 304, 334];
    var ydayFromDate = (date) => {
      var leap = isLeapYear(date.getFullYear());
      var monthDaysCumulative = leap ? MONTH_DAYS_LEAP_CUMULATIVE : MONTH_DAYS_REGULAR_CUMULATIVE;
      var yday = monthDaysCumulative[date.getMonth()] + date.getDate() - 1;
      return yday;
    };
    function __localtime_js(time, tmPtr) {
      time = bigintToI53Checked(time);
      var date = new Date(time * 1000);
      HEAP32[tmPtr >> 2] = date.getSeconds();
      HEAP32[tmPtr + 4 >> 2] = date.getMinutes();
      HEAP32[tmPtr + 8 >> 2] = date.getHours();
      HEAP32[tmPtr + 12 >> 2] = date.getDate();
      HEAP32[tmPtr + 16 >> 2] = date.getMonth();
      HEAP32[tmPtr + 20 >> 2] = date.getFullYear() - 1900;
      HEAP32[tmPtr + 24 >> 2] = date.getDay();
      var yday = ydayFromDate(date) | 0;
      HEAP32[tmPtr + 28 >> 2] = yday;
      HEAP32[tmPtr + 36 >> 2] = -(date.getTimezoneOffset() * 60);
      var start = new Date(date.getFullYear(), 0, 1);
      var summerOffset = new Date(date.getFullYear(), 6, 1).getTimezoneOffset();
      var winterOffset = start.getTimezoneOffset();
      var dst = (summerOffset != winterOffset && date.getTimezoneOffset() == Math.min(winterOffset, summerOffset)) | 0;
      HEAP32[tmPtr + 32 >> 2] = dst;
    }
    var timers = {};
    var handleException = (e) => {
      if (e instanceof ExitStatus || e == "unwind") {
        return EXITSTATUS;
      }
      quit_(1, e);
    };
    var keepRuntimeAlive = () => runtimeKeepaliveCounter > 0;
    var _proc_exit = (code) => {
      EXITSTATUS = code;
      if (!keepRuntimeAlive()) {
        ABORT = true;
      }
      quit_(code, new ExitStatus(code));
    };
    var exitJS = (status, implicit) => {
      EXITSTATUS = status;
      if (!keepRuntimeAlive()) {
        exitRuntime();
      }
      _proc_exit(status);
    };
    var _exit = exitJS;
    var maybeExit = () => {
      if (runtimeExited) {
        return;
      }
      if (!keepRuntimeAlive()) {
        try {
          _exit(EXITSTATUS);
        } catch (e) {
          handleException(e);
        }
      }
    };
    var callUserCallback = (func) => {
      if (runtimeExited || ABORT) {
        return;
      }
      try {
        return func();
      } catch (e) {
        handleException(e);
      } finally {
        maybeExit();
      }
    };
    var _emscripten_get_now = () => performance.now();
    var __setitimer_js = (which, timeout_ms) => {
      if (timers[which]) {
        clearTimeout(timers[which].id);
        delete timers[which];
      }
      if (!timeout_ms)
        return 0;
      var id = setTimeout(() => {
        delete timers[which];
        callUserCallback(() => __emscripten_timeout(which, _emscripten_get_now()));
      }, timeout_ms);
      timers[which] = {
        id,
        timeout_ms
      };
      return 0;
    };
    var stringToUTF8Array = (str, heap, outIdx, maxBytesToWrite) => {
      if (!(maxBytesToWrite > 0))
        return 0;
      var startIdx = outIdx;
      var endIdx = outIdx + maxBytesToWrite - 1;
      for (var i = 0;i < str.length; ++i) {
        var u = str.codePointAt(i);
        if (u <= 127) {
          if (outIdx >= endIdx)
            break;
          heap[outIdx++] = u;
        } else if (u <= 2047) {
          if (outIdx + 1 >= endIdx)
            break;
          heap[outIdx++] = 192 | u >> 6;
          heap[outIdx++] = 128 | u & 63;
        } else if (u <= 65535) {
          if (outIdx + 2 >= endIdx)
            break;
          heap[outIdx++] = 224 | u >> 12;
          heap[outIdx++] = 128 | u >> 6 & 63;
          heap[outIdx++] = 128 | u & 63;
        } else {
          if (outIdx + 3 >= endIdx)
            break;
          heap[outIdx++] = 240 | u >> 18;
          heap[outIdx++] = 128 | u >> 12 & 63;
          heap[outIdx++] = 128 | u >> 6 & 63;
          heap[outIdx++] = 128 | u & 63;
          i++;
        }
      }
      heap[outIdx] = 0;
      return outIdx - startIdx;
    };
    var stringToUTF8 = (str, outPtr, maxBytesToWrite) => stringToUTF8Array(str, HEAPU8, outPtr, maxBytesToWrite);
    var __tzset_js = (timezone, daylight, std_name, dst_name) => {
      var currentYear = new Date().getFullYear();
      var winter = new Date(currentYear, 0, 1);
      var summer = new Date(currentYear, 6, 1);
      var winterOffset = winter.getTimezoneOffset();
      var summerOffset = summer.getTimezoneOffset();
      var stdTimezoneOffset = Math.max(winterOffset, summerOffset);
      HEAPU32[timezone >> 2] = stdTimezoneOffset * 60;
      HEAP32[daylight >> 2] = Number(winterOffset != summerOffset);
      var extractZone = (timezoneOffset) => {
        var sign = timezoneOffset >= 0 ? "-" : "+";
        var absOffset = Math.abs(timezoneOffset);
        var hours = String(Math.floor(absOffset / 60)).padStart(2, "0");
        var minutes = String(absOffset % 60).padStart(2, "0");
        return `UTC${sign}${hours}${minutes}`;
      };
      var winterName = extractZone(winterOffset);
      var summerName = extractZone(summerOffset);
      if (summerOffset < winterOffset) {
        stringToUTF8(winterName, std_name, 17);
        stringToUTF8(summerName, dst_name, 17);
      } else {
        stringToUTF8(winterName, dst_name, 17);
        stringToUTF8(summerName, std_name, 17);
      }
    };
    var _emscripten_date_now = () => Date.now();
    var nowIsMonotonic = 1;
    var checkWasiClock = (clock_id) => clock_id >= 0 && clock_id <= 3;
    function _clock_time_get(clk_id, ignored_precision, ptime) {
      ignored_precision = bigintToI53Checked(ignored_precision);
      if (!checkWasiClock(clk_id)) {
        return 28;
      }
      var now;
      if (clk_id === 0) {
        now = _emscripten_date_now();
      } else if (nowIsMonotonic) {
        now = _emscripten_get_now();
      } else {
        return 52;
      }
      var nsec = Math.round(now * 1000 * 1000);
      HEAP64[ptime >> 3] = BigInt(nsec);
      return 0;
    }
    function writeBuffer(buffer, data) {
      const ptr = _malloc(data.length);
      HEAP8.set(data, ptr);
      HEAP32[buffer >> 2] = ptr;
      HEAP32[buffer + 4 >> 2] = data.length;
    }
    function writeBufferJSON(buffer, data) {
      const json = JSON.stringify(data);
      writeBuffer(buffer, encoder.encode(json));
    }
    var _emglken_file_delete = function emglken_file_delete(path_ptr, path_len) {
      return Asyncify.handleAsync(async () => {
        const path = UTF8ToString(path_ptr, path_len);
        await Dialog.delete(path);
      });
    };
    _emglken_file_delete.isAsync = true;
    function _emglken_file_delete_sync(path_ptr, path_len) {
      const path = UTF8ToString(path_ptr, path_len);
      Dialog.delete(path);
    }
    var _emglken_file_exists = function emglken_file_exists(path_ptr, path_len) {
      return Asyncify.handleAsync(async () => {
        const path = UTF8ToString(path_ptr, path_len);
        return Dialog.exists(path);
      });
    };
    _emglken_file_exists.isAsync = true;
    var _emglken_file_flush = function emglken_file_flush() {
      return Asyncify.handleAsync(async () => {
        await Dialog.write(emglken_files);
        emglken_files = {};
      });
    };
    _emglken_file_flush.isAsync = true;
    function _emglken_file_flush_sync() {
      Dialog.write(emglken_files);
    }
    var _emglken_file_read = function emglken_file_read(path_ptr, path_len, buffer) {
      return Asyncify.handleAsync(async () => {
        const path = UTF8ToString(path_ptr, path_len);
        const data = await Dialog.read(path);
        if (data) {
          writeBuffer(buffer, data);
          return true;
        }
        return false;
      });
    };
    _emglken_file_read.isAsync = true;
    function _emglken_file_write_buffer(path_ptr, path_len, buf_ptr, buf_len) {
      const path = UTF8ToString(path_ptr, path_len);
      const data = HEAP8.subarray(buf_ptr, buf_ptr + buf_len);
      emglken_files[path] = data;
    }
    function _emglken_get_dirs(buffer) {
      const dirs = Dialog.get_dirs();
      writeBufferJSON(buffer, dirs);
    }
    var _emglken_get_glkote_event = function emglken_get_glkote_event(buffer) {
      return Asyncify.handleAsync(async () => {
        if (!glkote_event_data) {
          await new Promise((resolve) => {
            glkote_event_ready = resolve;
          });
        }
        writeBufferJSON(buffer, glkote_event_data);
        glkote_event_data = null;
      });
    };
    _emglken_get_glkote_event.isAsync = true;
    function _emglken_send_glkote_update(update_ptr, update_len) {
      const obj = JSON.parse(UTF8ToString(update_ptr, update_len));
      GlkOte.update(obj);
    }
    var getHeapMax = () => 2147483648;
    var alignMemory = (size, alignment) => Math.ceil(size / alignment) * alignment;
    var growMemory = (size) => {
      var oldHeapSize = wasmMemory.buffer.byteLength;
      var pages = (size - oldHeapSize + 65535) / 65536 | 0;
      try {
        wasmMemory.grow(pages);
        updateMemoryViews();
        return 1;
      } catch (e) {}
    };
    var _emscripten_resize_heap = (requestedSize) => {
      var oldSize = HEAPU8.length;
      requestedSize >>>= 0;
      var maxHeapSize = getHeapMax();
      if (requestedSize > maxHeapSize) {
        return false;
      }
      for (var cutDown = 1;cutDown <= 4; cutDown *= 2) {
        var overGrownHeapSize = oldSize * (1 + 0.2 / cutDown);
        overGrownHeapSize = Math.min(overGrownHeapSize, requestedSize + 100663296);
        var newSize = Math.min(maxHeapSize, alignMemory(Math.max(requestedSize, overGrownHeapSize), 65536));
        var replacement = growMemory(newSize);
        if (replacement) {
          return true;
        }
      }
      return false;
    };
    var ENV = {};
    var getExecutableName = () => thisProgram || "./this.program";
    var getEnvStrings = () => {
      if (!getEnvStrings.strings) {
        var lang = (globalThis.navigator?.language ?? "C").replace("-", "_") + ".UTF-8";
        var env = {
          USER: "web_user",
          LOGNAME: "web_user",
          PATH: "/",
          PWD: "/",
          HOME: "/home/web_user",
          LANG: lang,
          _: getExecutableName()
        };
        for (var x in ENV) {
          if (ENV[x] === undefined)
            delete env[x];
          else
            env[x] = ENV[x];
        }
        var strings = [];
        for (var x in env) {
          strings.push(`${x}=${env[x]}`);
        }
        getEnvStrings.strings = strings;
      }
      return getEnvStrings.strings;
    };
    var _environ_get = (__environ, environ_buf) => {
      var bufSize = 0;
      var envp = 0;
      for (var string of getEnvStrings()) {
        var ptr = environ_buf + bufSize;
        HEAPU32[__environ + envp >> 2] = ptr;
        bufSize += stringToUTF8(string, ptr, Infinity) + 1;
        envp += 4;
      }
      return 0;
    };
    var lengthBytesUTF8 = (str) => {
      var len = 0;
      for (var i = 0;i < str.length; ++i) {
        var c = str.charCodeAt(i);
        if (c <= 127) {
          len++;
        } else if (c <= 2047) {
          len += 2;
        } else if (c >= 55296 && c <= 57343) {
          len += 4;
          ++i;
        } else {
          len += 3;
        }
      }
      return len;
    };
    var _environ_sizes_get = (penviron_count, penviron_buf_size) => {
      var strings = getEnvStrings();
      HEAPU32[penviron_count >> 2] = strings.length;
      var bufSize = 0;
      for (var string of strings) {
        bufSize += lengthBytesUTF8(string) + 1;
      }
      HEAPU32[penviron_buf_size >> 2] = bufSize;
      return 0;
    };
    var _fd_close = (fd) => 52;
    var _fd_read = (fd, iov, iovcnt, pnum) => 52;
    function _fd_seek(fd, offset, whence, newOffset) {
      offset = bigintToI53Checked(offset);
      return 70;
    }
    var printCharBuffers = [null, [], []];
    var UTF8ArrayToString = (heapOrArray, idx = 0, maxBytesToRead, ignoreNul) => {
      var endPtr = findStringEnd(heapOrArray, idx, maxBytesToRead, ignoreNul);
      return UTF8Decoder.decode(heapOrArray.buffer ? heapOrArray.subarray(idx, endPtr) : new Uint8Array(heapOrArray.slice(idx, endPtr)));
    };
    var printChar = (stream, curr) => {
      var buffer = printCharBuffers[stream];
      if (curr === 0 || curr === 10) {
        (stream === 1 ? out : err)(UTF8ArrayToString(buffer));
        buffer.length = 0;
      } else {
        buffer.push(curr);
      }
    };
    var flush_NO_FILESYSTEM = () => {
      _fflush(0);
      if (printCharBuffers[1].length)
        printChar(1, 10);
      if (printCharBuffers[2].length)
        printChar(2, 10);
    };
    var _fd_write = (fd, iov, iovcnt, pnum) => {
      var num = 0;
      for (var i = 0;i < iovcnt; i++) {
        var ptr = HEAPU32[iov >> 2];
        var len = HEAPU32[iov + 4 >> 2];
        iov += 8;
        for (var j = 0;j < len; j++) {
          printChar(fd, HEAPU8[ptr + j]);
        }
        num += len;
      }
      HEAPU32[pnum >> 2] = num;
      return 0;
    };
    var initRandomFill = () => {
      if (ENVIRONMENT_IS_NODE) {
        var nodeCrypto = require2("node:crypto");
        return (view) => nodeCrypto.randomFillSync(view);
      }
      return (view) => (crypto.getRandomValues(view), 0);
    };
    var randomFill = (view) => (randomFill = initRandomFill())(view);
    var _random_get = (buffer, size) => randomFill(HEAPU8.subarray(buffer, buffer + size));
    var stackAlloc = (sz) => __emscripten_stack_alloc(sz);
    var stringToUTF8OnStack = (str) => {
      var size = lengthBytesUTF8(str) + 1;
      var ret = stackAlloc(size);
      stringToUTF8(str, ret, size);
      return ret;
    };
    var runAndAbortIfError = (func) => {
      try {
        return func();
      } catch (e) {
        abort(e);
      }
    };
    var runtimeKeepalivePush = () => {
      runtimeKeepaliveCounter += 1;
    };
    var runtimeKeepalivePop = () => {
      runtimeKeepaliveCounter -= 1;
    };
    var Asyncify = {
      instrumentWasmImports(imports) {
        var importPattern = /^(invoke_.*|__asyncjs__.*)$/;
        for (let [x, original] of Object.entries(imports)) {
          if (typeof original == "function") {
            let isAsyncifyImport = original.isAsync || importPattern.test(x);
          }
        }
      },
      instrumentFunction(original) {
        var wrapper = (...args) => {
          Asyncify.exportCallStack.push(original);
          try {
            return original(...args);
          } finally {
            if (!ABORT) {
              var top = Asyncify.exportCallStack.pop();
              Asyncify.maybeStopUnwind();
            }
          }
        };
        Asyncify.funcWrappers.set(original, wrapper);
        return wrapper;
      },
      instrumentWasmExports(exports) {
        var ret = {};
        for (let [x, original] of Object.entries(exports)) {
          if (typeof original == "function") {
            var wrapper = Asyncify.instrumentFunction(original);
            ret[x] = wrapper;
          } else {
            ret[x] = original;
          }
        }
        return ret;
      },
      State: {
        Normal: 0,
        Unwinding: 1,
        Rewinding: 2,
        Disabled: 3
      },
      state: 0,
      StackSize: 8192,
      currData: null,
      handleSleepReturnValue: 0,
      exportCallStack: [],
      callstackFuncToId: new Map,
      callStackIdToFunc: new Map,
      funcWrappers: new Map,
      callStackId: 0,
      asyncPromiseHandlers: null,
      sleepCallbacks: [],
      getCallStackId(func) {
        if (!Asyncify.callstackFuncToId.has(func)) {
          var id = Asyncify.callStackId++;
          Asyncify.callstackFuncToId.set(func, id);
          Asyncify.callStackIdToFunc.set(id, func);
        }
        return Asyncify.callstackFuncToId.get(func);
      },
      maybeStopUnwind() {
        if (Asyncify.currData && Asyncify.state === Asyncify.State.Unwinding && Asyncify.exportCallStack.length === 0) {
          Asyncify.state = Asyncify.State.Normal;
          runtimeKeepalivePush();
          runAndAbortIfError(_asyncify_stop_unwind);
          if (typeof Fibers != "undefined") {
            Fibers.trampoline();
          }
        }
      },
      whenDone() {
        return new Promise((resolve, reject) => {
          Asyncify.asyncPromiseHandlers = {
            resolve,
            reject
          };
        });
      },
      allocateData() {
        var ptr = _malloc(12 + Asyncify.StackSize);
        Asyncify.setDataHeader(ptr, ptr + 12, Asyncify.StackSize);
        Asyncify.setDataRewindFunc(ptr);
        return ptr;
      },
      setDataHeader(ptr, stack, stackSize) {
        HEAPU32[ptr >> 2] = stack;
        HEAPU32[ptr + 4 >> 2] = stack + stackSize;
      },
      setDataRewindFunc(ptr) {
        var bottomOfCallStack = Asyncify.exportCallStack[0];
        var rewindId = Asyncify.getCallStackId(bottomOfCallStack);
        HEAP32[ptr + 8 >> 2] = rewindId;
      },
      getDataRewindFunc(ptr) {
        var id = HEAP32[ptr + 8 >> 2];
        var func = Asyncify.callStackIdToFunc.get(id);
        return func;
      },
      doRewind(ptr) {
        var original = Asyncify.getDataRewindFunc(ptr);
        var func = Asyncify.funcWrappers.get(original);
        runtimeKeepalivePop();
        return callUserCallback(func);
      },
      handleSleep(startAsync) {
        if (ABORT)
          return;
        if (Asyncify.state === Asyncify.State.Normal) {
          var reachedCallback = false;
          var reachedAfterCallback = false;
          startAsync((handleSleepReturnValue = 0) => {
            if (ABORT)
              return;
            Asyncify.handleSleepReturnValue = handleSleepReturnValue;
            reachedCallback = true;
            if (!reachedAfterCallback) {
              return;
            }
            Asyncify.state = Asyncify.State.Rewinding;
            runAndAbortIfError(() => _asyncify_start_rewind(Asyncify.currData));
            if (typeof MainLoop != "undefined" && MainLoop.func) {
              MainLoop.resume();
            }
            var asyncWasmReturnValue, isError = false;
            try {
              asyncWasmReturnValue = Asyncify.doRewind(Asyncify.currData);
            } catch (err) {
              asyncWasmReturnValue = err;
              isError = true;
            }
            var handled = false;
            if (!Asyncify.currData) {
              var asyncPromiseHandlers = Asyncify.asyncPromiseHandlers;
              if (asyncPromiseHandlers) {
                Asyncify.asyncPromiseHandlers = null;
                (isError ? asyncPromiseHandlers.reject : asyncPromiseHandlers.resolve)(asyncWasmReturnValue);
                handled = true;
              }
            }
            if (isError && !handled) {
              throw asyncWasmReturnValue;
            }
          });
          reachedAfterCallback = true;
          if (!reachedCallback) {
            Asyncify.state = Asyncify.State.Unwinding;
            Asyncify.currData = Asyncify.allocateData();
            if (typeof MainLoop != "undefined" && MainLoop.func) {
              MainLoop.pause();
            }
            runAndAbortIfError(() => _asyncify_start_unwind(Asyncify.currData));
          }
        } else if (Asyncify.state === Asyncify.State.Rewinding) {
          Asyncify.state = Asyncify.State.Normal;
          runAndAbortIfError(_asyncify_stop_rewind);
          _free(Asyncify.currData);
          Asyncify.currData = null;
          Asyncify.sleepCallbacks.forEach(callUserCallback);
        } else {
          abort(`invalid state: ${Asyncify.state}`);
        }
        return Asyncify.handleSleepReturnValue;
      },
      handleAsync: (startAsync) => Asyncify.handleSleep(async (wakeUp) => {
        wakeUp(await startAsync());
      })
    };
    let emglken_files = {};
    const encoder = new TextEncoder;
    {
      if (Module["wasmBinary"])
        wasmBinary = Module["wasmBinary"];
    }
    var _malloc, _free, _main, ___funcs_on_exit, _fflush, __emscripten_timeout, _setThrew, __emscripten_stack_restore, __emscripten_stack_alloc, _emscripten_stack_get_current, dynCall_iii, dynCall_vii, dynCall_vi, dynCall_iiii, dynCall_viiii, dynCall_ii, dynCall_iiiii, dynCall_viii, dynCall_viiiiiiii, dynCall_viiiii, dynCall_iiiiii, dynCall_viiiiii, dynCall_iiiiiiiii, dynCall_viiiiiiiii, dynCall_iiiiiii, dynCall_viiiiiiiiiii, dynCall_iiiiiiiiii, dynCall_iiiiiiii, dynCall_iiiiiiiiiii, dynCall_v, dynCall_iiiiiiiiiiiiii, dynCall_iiiiiiiiiiiiiiiiii, dynCall_viiiiiii, dynCall_viiiiiiiiiiiiiii, dynCall_i, dynCall_iiiiiiiiiiii, dynCall_iiiiiiiiiiiiiiii, dynCall_iiiiiiiiiiiii, dynCall_jiji, dynCall_iidiiii, _asyncify_start_unwind, _asyncify_stop_unwind, _asyncify_start_rewind, _asyncify_stop_rewind, memory, __indirect_function_table, wasmMemory, wasmTable;
    function assignWasmExports(wasmExports) {
      _malloc = wasmExports["ra"];
      _free = wasmExports["sa"];
      _main = Module["_main"] = wasmExports["ua"];
      ___funcs_on_exit = wasmExports["va"];
      _fflush = wasmExports["wa"];
      __emscripten_timeout = wasmExports["xa"];
      _setThrew = Module["_setThrew"] = wasmExports["ya"];
      __emscripten_stack_restore = wasmExports["za"];
      __emscripten_stack_alloc = wasmExports["Aa"];
      _emscripten_stack_get_current = wasmExports["Ba"];
      dynCall_iii = dynCalls["iii"] = wasmExports["Ca"];
      dynCall_vii = dynCalls["vii"] = wasmExports["Da"];
      dynCall_vi = dynCalls["vi"] = wasmExports["Ea"];
      dynCall_iiii = dynCalls["iiii"] = wasmExports["Fa"];
      dynCall_viiii = dynCalls["viiii"] = wasmExports["Ga"];
      dynCall_ii = dynCalls["ii"] = wasmExports["Ha"];
      dynCall_iiiii = dynCalls["iiiii"] = wasmExports["Ia"];
      dynCall_viii = dynCalls["viii"] = wasmExports["Ja"];
      dynCall_viiiiiiii = dynCalls["viiiiiiii"] = wasmExports["Ka"];
      dynCall_viiiii = dynCalls["viiiii"] = wasmExports["La"];
      dynCall_iiiiii = dynCalls["iiiiii"] = wasmExports["Ma"];
      dynCall_viiiiii = dynCalls["viiiiii"] = wasmExports["Na"];
      dynCall_iiiiiiiii = dynCalls["iiiiiiiii"] = wasmExports["Oa"];
      dynCall_viiiiiiiii = dynCalls["viiiiiiiii"] = wasmExports["Pa"];
      dynCall_iiiiiii = dynCalls["iiiiiii"] = wasmExports["Qa"];
      dynCall_viiiiiiiiiii = dynCalls["viiiiiiiiiii"] = wasmExports["Ra"];
      dynCall_iiiiiiiiii = dynCalls["iiiiiiiiii"] = wasmExports["Sa"];
      dynCall_iiiiiiii = dynCalls["iiiiiiii"] = wasmExports["Ta"];
      dynCall_iiiiiiiiiii = dynCalls["iiiiiiiiiii"] = wasmExports["Ua"];
      dynCall_v = dynCalls["v"] = wasmExports["Va"];
      dynCall_iiiiiiiiiiiiii = dynCalls["iiiiiiiiiiiiii"] = wasmExports["Wa"];
      dynCall_iiiiiiiiiiiiiiiiii = dynCalls["iiiiiiiiiiiiiiiiii"] = wasmExports["Xa"];
      dynCall_viiiiiii = dynCalls["viiiiiii"] = wasmExports["Ya"];
      dynCall_viiiiiiiiiiiiiii = dynCalls["viiiiiiiiiiiiiii"] = wasmExports["Za"];
      dynCall_i = dynCalls["i"] = wasmExports["_a"];
      dynCall_iiiiiiiiiiii = dynCalls["iiiiiiiiiiii"] = wasmExports["$a"];
      dynCall_iiiiiiiiiiiiiiii = dynCalls["iiiiiiiiiiiiiiii"] = wasmExports["ab"];
      dynCall_iiiiiiiiiiiii = dynCalls["iiiiiiiiiiiii"] = wasmExports["bb"];
      dynCall_jiji = dynCalls["jiji"] = wasmExports["cb"];
      dynCall_iidiiii = dynCalls["iidiiii"] = wasmExports["db"];
      _asyncify_start_unwind = wasmExports["eb"];
      _asyncify_stop_unwind = wasmExports["fb"];
      _asyncify_start_rewind = wasmExports["gb"];
      _asyncify_stop_rewind = wasmExports["hb"];
      memory = wasmMemory = wasmExports["pa"];
      __indirect_function_table = wasmTable = wasmExports["ta"];
    }
    var wasmImports = {
      oa: ___call_sighandler,
      F: ___syscall_fcntl64,
      na: ___syscall_getcwd,
      ma: ___syscall_getdents64,
      la: ___syscall_ioctl,
      ka: ___syscall_lstat64,
      ja: ___syscall_mkdirat,
      ia: ___syscall_newfstatat,
      E: ___syscall_openat,
      ha: ___syscall_readlinkat,
      ga: ___syscall_rmdir,
      fa: ___syscall_stat64,
      Z: __abort_js,
      Y: __emscripten_runtime_keepalive_clear,
      X: __emscripten_throw_longjmp,
      W: __gmtime_js,
      V: __localtime_js,
      U: __setitimer_js,
      T: __tzset_js,
      ea: _clock_time_get,
      S: _emglken_file_delete,
      R: _emglken_file_delete_sync,
      Q: _emglken_file_exists,
      D: _emglken_file_flush,
      P: _emglken_file_flush_sync,
      O: _emglken_file_read,
      B: _emglken_file_write_buffer,
      N: _emglken_get_dirs,
      M: _emglken_get_glkote_event,
      A: _emglken_send_glkote_update,
      L: _emscripten_date_now,
      z: _emscripten_get_now,
      K: _emscripten_resize_heap,
      da: _environ_get,
      ca: _environ_sizes_get,
      J: _exit,
      x: _fd_close,
      ba: _fd_read,
      aa: _fd_seek,
      w: _fd_write,
      I: invoke_i,
      c: invoke_ii,
      e: invoke_iii,
      b: invoke_iiii,
      g: invoke_iiiii,
      k: invoke_iiiiii,
      l: invoke_iiiiiii,
      m: invoke_iiiiiiii,
      s: invoke_iiiiiiiii,
      t: invoke_iiiiiiiiii,
      o: invoke_iiiiiiiiiii,
      y: invoke_iiiiiiiiiiii,
      q: invoke_iiiiiiiiiiiiii,
      C: invoke_iiiiiiiiiiiiiiii,
      v: invoke_iiiiiiiiiiiiiiiiii,
      i: invoke_v,
      f: invoke_vi,
      d: invoke_vii,
      a: invoke_viii,
      h: invoke_viiii,
      p: invoke_viiiii,
      n: invoke_viiiiii,
      H: invoke_viiiiiii,
      r: invoke_viiiiiiii,
      j: invoke_viiiiiiiii,
      u: invoke_viiiiiiiiiii,
      G: invoke_viiiiiiiiiiiiiii,
      $: _proc_exit,
      _: _random_get
    };
    function invoke_viii(index, a1, a2, a3) {
      var sp = stackSave();
      try {
        dynCall_viii(index, a1, a2, a3);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_vii(index, a1, a2) {
      var sp = stackSave();
      try {
        dynCall_vii(index, a1, a2);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_iiiiii(index, a1, a2, a3, a4, a5) {
      var sp = stackSave();
      try {
        return dynCall_iiiiii(index, a1, a2, a3, a4, a5);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_iii(index, a1, a2) {
      var sp = stackSave();
      try {
        return dynCall_iii(index, a1, a2);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_viiiiii(index, a1, a2, a3, a4, a5, a6) {
      var sp = stackSave();
      try {
        dynCall_viiiiii(index, a1, a2, a3, a4, a5, a6);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_iiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8) {
      var sp = stackSave();
      try {
        return dynCall_iiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_iiii(index, a1, a2, a3) {
      var sp = stackSave();
      try {
        return dynCall_iiii(index, a1, a2, a3);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_viiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9) {
      var sp = stackSave();
      try {
        dynCall_viiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_vi(index, a1) {
      var sp = stackSave();
      try {
        dynCall_vi(index, a1);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_viiii(index, a1, a2, a3, a4) {
      var sp = stackSave();
      try {
        dynCall_viiii(index, a1, a2, a3, a4);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_iiiiiii(index, a1, a2, a3, a4, a5, a6) {
      var sp = stackSave();
      try {
        return dynCall_iiiiiii(index, a1, a2, a3, a4, a5, a6);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_viiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11) {
      var sp = stackSave();
      try {
        dynCall_viiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_ii(index, a1) {
      var sp = stackSave();
      try {
        return dynCall_ii(index, a1);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_viiiii(index, a1, a2, a3, a4, a5) {
      var sp = stackSave();
      try {
        dynCall_viiiii(index, a1, a2, a3, a4, a5);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_iiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9) {
      var sp = stackSave();
      try {
        return dynCall_iiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_iiiii(index, a1, a2, a3, a4) {
      var sp = stackSave();
      try {
        return dynCall_iiiii(index, a1, a2, a3, a4);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_iiiiiiii(index, a1, a2, a3, a4, a5, a6, a7) {
      var sp = stackSave();
      try {
        return dynCall_iiiiiiii(index, a1, a2, a3, a4, a5, a6, a7);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_iiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10) {
      var sp = stackSave();
      try {
        return dynCall_iiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_v(index) {
      var sp = stackSave();
      try {
        dynCall_v(index);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_iiiiiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11, a12, a13) {
      var sp = stackSave();
      try {
        return dynCall_iiiiiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11, a12, a13);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_iiiiiiiiiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11, a12, a13, a14, a15, a16, a17) {
      var sp = stackSave();
      try {
        return dynCall_iiiiiiiiiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11, a12, a13, a14, a15, a16, a17);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_viiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8) {
      var sp = stackSave();
      try {
        dynCall_viiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_viiiiiii(index, a1, a2, a3, a4, a5, a6, a7) {
      var sp = stackSave();
      try {
        dynCall_viiiiiii(index, a1, a2, a3, a4, a5, a6, a7);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_viiiiiiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11, a12, a13, a14, a15) {
      var sp = stackSave();
      try {
        dynCall_viiiiiiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11, a12, a13, a14, a15);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_i(index) {
      var sp = stackSave();
      try {
        return dynCall_i(index);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_iiiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11) {
      var sp = stackSave();
      try {
        return dynCall_iiiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function invoke_iiiiiiiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11, a12, a13, a14, a15) {
      var sp = stackSave();
      try {
        return dynCall_iiiiiiiiiiiiiiii(index, a1, a2, a3, a4, a5, a6, a7, a8, a9, a10, a11, a12, a13, a14, a15);
      } catch (e) {
        stackRestore(sp);
        if (!(e instanceof EmscriptenEH))
          throw e;
        _setThrew(1, 0);
      }
    }
    function callMain(args = []) {
      var entryFunction = _main;
      args.unshift(thisProgram);
      var argc = args.length;
      var argv = stackAlloc((argc + 1) * 4);
      var argv_ptr = argv;
      for (var arg of args) {
        HEAPU32[argv_ptr >> 2] = stringToUTF8OnStack(arg);
        argv_ptr += 4;
      }
      HEAPU32[argv_ptr >> 2] = 0;
      try {
        var ret = entryFunction(argc, argv);
        exitJS(ret, true);
        return ret;
      } catch (e) {
        return handleException(e);
      }
    }
    function run(args = arguments_) {
      preRun();
      function doRun() {
        Module["calledRun"] = true;
        if (ABORT)
          return;
        initRuntime();
        preMain();
        readyPromiseResolve?.(Module);
        var noInitialRun = true;
        if (!noInitialRun)
          callMain(args);
        postRun();
      }
      {
        doRun();
      }
    }
    var wasmExports;
    wasmExports = await createWasm();
    run();
    if (runtimeInitialized) {
      moduleRtn = Module;
    } else {
      moduleRtn = new Promise((resolve, reject) => {
        readyPromiseResolve = resolve;
        readyPromiseReject = reject;
      });
    }
    return moduleRtn;
  }
  var tads_default = Module;

  // entry-tads.mjs
  globalThis.__tadsModuleFactory = tads_default;
})();

/* ---------------- общее для движков emglken (engines/README.md) ---------------- */

  /* Подпись игры: размер и хеш содержимого. Одна и та же до и после запуска,
     поэтому папка сейвов не «переезжает». */
  function fnv1a(u8) {
    var h = 0x811c9dc5;
    for (var i = 0; i < u8.length; i++) {
      h ^= u8[i];
      h = (h + ((h << 1) + (h << 4) + (h << 7) + (h << 8) + (h << 24))) >>> 0;
    }
    return ('0000000' + h.toString(16)).slice(-8);
  }

  /* Куда движок кладёт файл — по имени видно, сейв это, транскрипт или данные. */
  function usageForName(name) {
    if (/\.(t3v|t2v|sav|glksave)$/i.test(name)) return 'save';
    if (/\.(txt|log|trs|script)$/i.test(name)) return 'transcript';
    if (/\.(cmd|command)$/i.test(name)) return 'command';
    return 'data';
  }

  function baseName(path) {
    var name = String(path == null ? '' : path).replace(/^.*[\\\/]/, '');
    return name || 'save';
  }

  /* Движок отдаёт HEAP8.subarray (знаковые байты). Dialog ждёт обычный
     массив значений 0..255 — иначе сейв не попадает в нативное хранилище. */
  function bytesToArray(bytes) {
    if (!bytes) return [];
    var out = [];
    for (var i = 0; i < bytes.length; i++) out.push(bytes[i] & 0xff);
    return out;
  }

  /* Каталоги для движка: свой рабочий каталог на игру, чтобы данные разных
     игр не смешивались. */
  function emglkenDirs(gameId) {
    var slug = String(gameId || 'game').toLowerCase().replace(/[^a-z0-9_-]+/g, '-').slice(0, 40) || 'game';
    return {
      storyfile: '/',
      system_cwd: '/',
      temp: '/tmp',
      working: '/usr/' + slug
    };
  }

  /* Движки emglken зовут Dialog через await: exists/read/write/delete,
     get_dirs и (у Hugo) set_storyfile_dir. Внутри — тот же DialogClass, что
     и у остальных движков, поэтому патч сейвов ядра (window.Dialog) работает
     и здесь. */
  function makeEmglkenDialog(gameId, preload, dirs) {
    var dlg = new DialogClass();
    dlg['async'] = true;

    function refFor(path) {
      var name = baseName(path);
      return dlg.file_construct_ref(name, usageForName(name), gameId);
    }

    dlg.get_dirs = function () { return dirs; };

    /* Hugo просит каталог стори-файла: ресурсы он ищет рядом с игрой. */
    dlg.set_storyfile_dir = function (path) {
      var dir = String(path == null ? '/' : path);
      if (dir.charAt(dir.length - 1) !== '/') dir += '/';
      dirs.storyfile = dir;
      dirs.working = dir;
      return dirs;
    };

    dlg.exists = function (path) {
      if (Object.prototype.hasOwnProperty.call(preload, path)) return Promise.resolve(true);
      try { return Promise.resolve(!!dlg.file_ref_exists(refFor(path))); }
      catch (e) { return Promise.resolve(false); }
    };

    dlg.read = function (path) {
      if (Object.prototype.hasOwnProperty.call(preload, path)) return Promise.resolve(preload[path]);
      var data = null;
      try { data = dlg.file_read(refFor(path), false); } catch (e) { data = null; }
      if (!data || typeof data === 'string') return Promise.resolve(null);
      if (data instanceof Uint8Array) return Promise.resolve(data);
      try { return Promise.resolve(new Uint8Array(data)); } catch (e) { return Promise.resolve(null); }
    };

    dlg.write = function (files) {
      var list = files || {};
      for (var path in list) {
        if (!Object.prototype.hasOwnProperty.call(list, path)) continue;
        var bytes = list[path];
        if (!bytes) continue;
        try { dlg.file_write(refFor(path), bytesToArray(bytes), false); } catch (e) {}
      }
      return Promise.resolve();
    };

    dlg.delete = function (path) {
      if (Object.prototype.hasOwnProperty.call(preload, path)) {
        delete preload[path];
        return Promise.resolve();
      }
      try { dlg.file_remove_ref(refFor(path)); } catch (e) {}
      return Promise.resolve();
    };

    return dlg;
  }

  /* Запуск wasm-движка: GlkOte готов, остаётся отдать ему Dialog и дождаться
     первого апдейта — это и есть «игра стартовала». */
  function emglkenBoot(opts, factoryName, storyPath, dialog, glkote, tag) {
    var fail = function (e) {
      var msg = (e && e.message) || e || 'unknown error';
      if (opts && opts.onError) opts.onError(String(msg));
    };

    var ready = false;
    var fireReady = function () {
      if (ready) return;
      ready = true;
      if (opts && opts.onReady) opts.onReady();
    };

    if (glkote.update) {
      var origUpdate = glkote.update;
      glkote.update = function (data) {
        var res;
        try { res = origUpdate.call(glkote, data); }
        catch (e) { fail(e); return; }
        setTimeout(fireReady, 0);
        return res;
      };
    }

    var factory = window[factoryName];
    if (typeof factory !== 'function') { fail(tag + ' module is not loaded'); return; }

    factory({
      noExitRuntime: true,
      print: function (text) { if (window.console && console.log) console.log('[' + tag + '] ' + text); },
      printErr: function (text) { if (window.console && console.warn) console.warn('[' + tag + '] ' + text); }
    }).then(function (vm) {
      try {
        vm.start({ arguments: [storyPath], Dialog: dialog, GlkOte: glkote });
      } catch (e) { fail(e); }
    }, fail);
  }

/* ---------------- контракт движка (engines/README.md) ---------------- */

  var TADS_VERSION = '3.1.3';

  function tadsSignature(u8) {
    if (!u8 || !u8.length) return '';
    var kind = (u8[0] === 0x54 && u8[1] === 0x33) ? '3' : '2';
    return 'tads' + kind + '-' + u8.length + '-' + fnv1a(u8);
  }

  window.TadsEngine = {
    id: 'tads',
    name: 'TADS',
    version: TADS_VERSION,

    getSignature: tadsSignature,
    getStorySignature: tadsSignature,

    init: function (opts) {
      var u8 = opts && opts.gameBytes;
      if (!u8 || !u8.length) {
        if (opts && opts.onError) opts.onError('no game data');
        return;
      }

      var isT3 = (u8[0] === 0x54 && u8[1] === 0x33);
      var storyPath = isT3 ? '/game.t3' : '/game.gam';
      var gameId = (opts && opts.gameId) || '';

      var glkote = new GlkOteClass();
      var dirs = emglkenDirs(gameId);

      var preload = {};
      preload[storyPath] = u8;

      var dialog = makeEmglkenDialog(gameId, preload, dirs);

      /* Ядро патчит window.Dialog — сейвы TADS идут в общее хранилище игры. */
      window.GlkOte = glkote;
      window.Dialog = dialog;

      emglkenBoot(opts, '__tadsModuleFactory', storyPath, dialog, glkote, 'tads');
    }
  };
})();
