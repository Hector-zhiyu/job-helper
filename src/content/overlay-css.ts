// 页面浮动面板样式（Shadow DOM 内，与网站样式隔离）
export const overlayCss = (fontBase: string) => `
@font-face{font-family:"SG";src:url(${fontBase}sg-500.woff2) format("woff2");font-weight:400 500}
@font-face{font-family:"SG";src:url(${fontBase}sg-700.woff2) format("woff2");font-weight:600 700}
:host{all:initial}
.wrap{position:fixed;right:18px;bottom:18px;z-index:2147483646;display:flex;flex-direction:column;align-items:flex-end;gap:10px;
  font:13px/1.5 "SG","PingFang SC","Hiragino Sans GB","Microsoft YaHei",system-ui,sans-serif;color:#17202E;-webkit-font-smoothing:antialiased}
button{font:inherit;color:inherit;cursor:pointer;border:0;background:none}
button:focus-visible{outline:2px solid #2442B0;outline-offset:2px}
.stripe{display:block;background:repeating-linear-gradient(-45deg,#D8432F 0 7px,#fff 7px 11px,#2442B0 11px 18px,#fff 18px 22px);background-size:31px 31px}
.pill{order:2;display:flex;align-items:center;gap:9px;height:38px;padding:0 15px 0 0;border-radius:19px;background:#fff;overflow:hidden;
  box-shadow:0 1px 0 #DDE1E4,0 6px 20px rgba(23,32,46,.16);font-weight:600}
.pill .stripe{width:12px;height:100%}
.pill.busy .stripe{animation:mail 1.1s linear infinite}
.pill.alert{background:#17202E;color:#fff}
@keyframes mail{to{background-position:31px 0}}
@media (prefers-reduced-motion:reduce){.pill.busy .stripe{animation:none}}
.panel{order:1;width:304px;background:#fff;border-radius:14px;overflow:hidden;box-shadow:0 1px 0 #DDE1E4,0 18px 50px rgba(23,32,46,.22)}
.panel[hidden]{display:none}
header{display:flex;align-items:center;gap:12px;padding:12px 12px 10px 0}
header .stripe{width:6px;align-self:stretch;border-radius:0 3px 3px 0}
header div{flex:1;min-width:0}
header b{display:block;font-size:15px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
header small{display:block;color:#687080;font-size:12px}
.x{font-size:20px;line-height:1;color:#687080;padding:2px 6px;border-radius:6px}
.x:hover{background:#F1F3F2}
.acts{display:flex;flex-direction:column;padding:4px 8px 10px}
.acts button{text-align:left;padding:9px 10px;border-radius:9px}
.acts button:hover:not(:disabled){background:#EEF1FA}
.acts button:disabled{opacity:.45;cursor:default}
.acts b{display:block;font-weight:600;font-size:13.5px}
.acts small{display:block;color:#687080;font-size:12px}
.acts .link{color:#2442B0;font-weight:500;padding-top:6px}
.run{margin:0 12px 8px;padding:10px 12px;border-radius:10px;background:#F1F3F2}
.run.confirm,.run.need_user{background:#FFF4F1;box-shadow:inset 3px 0 #D8432F}
.run.done{background:#EEF6F1;box-shadow:inset 3px 0 #2E7A4E}
.runhead{display:flex;gap:8px;align-items:baseline}
.runhead span{color:#687080;font-size:12px;white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
.run p{margin:4px 0 0;font-size:12.5px}
.row{display:flex;flex-wrap:wrap;gap:6px;margin-top:8px}
.row button{padding:5px 11px;border-radius:8px;background:#fff;box-shadow:inset 0 0 0 1px #DDE1E4;font-size:12.5px}
.row button:hover{background:#F6F7F5}
.row .pri{background:#2442B0;color:#fff;box-shadow:none}
.row .pri:hover{background:#1C3590}
.row .ok{background:#2E7A4E;color:#fff;box-shadow:none}
`;
