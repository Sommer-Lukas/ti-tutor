/** style.ts — Styles of the static pages, with the colours of src/assets/main.css. */

const light = `--bg:hsl(220 20% 98%);--card:#fff;--fg:hsl(224 22% 14%);--muted:hsl(220 10% 39%);--primary:hsl(224 68% 48%);--on-primary:#fff;--link:hsl(224 68% 36%);--border:hsl(220 14% 88%);--yes:hsl(154 64% 27%);--no:hsl(0 66% 45%);color-scheme:light`
const dark = `--bg:hsl(222 14% 9%);--card:hsl(222 13% 13%);--fg:hsl(220 16% 92%);--muted:hsl(220 9% 67%);--primary:hsl(222 90% 72%);--on-primary:hsl(222 45% 11%);--link:hsl(222 92% 82%);--border:hsl(222 10% 23%);--yes:hsl(152 48% 60%);--no:hsl(0 82% 72%);color-scheme:dark`

export const STYLE = `
:root{${light}}
:root.dark{${dark}}
*{box-sizing:border-box}
body{margin:0;background:var(--bg);color:var(--fg);font:1rem/1.65 ui-sans-serif,system-ui,sans-serif}
a{color:var(--link);text-underline-offset:2px}
a:focus-visible{outline:2px solid var(--primary);outline-offset:2px}
.bar{border-bottom:1px solid var(--border);background:var(--card)}
.bar nav{display:flex;flex-wrap:wrap;align-items:center;gap:.25rem 1.25rem;max-width:46rem;min-height:3.5rem;margin:auto;padding:.5rem 1.25rem;font-size:.9375rem}
.bar a{color:inherit;text-decoration:none}
.bar a:hover{text-decoration:underline}
.bar .home{font-weight:600}
.bar .lang{margin-left:auto}
main{max-width:46rem;margin:auto;padding:2rem 1.25rem 3rem}
h1{margin:0 0 1rem;font-size:clamp(1.625rem,5vw,2.125rem);line-height:1.2;letter-spacing:-.015em;text-wrap:balance;overflow-wrap:anywhere}
h3{margin:1.25rem 0 .25rem;font-size:1.0625rem}
h2{margin:2.25rem 0 .5rem;font-size:1.25rem;line-height:1.35}
p{margin:0 0 1rem;max-width:42rem}
ul{margin:0 0 1rem;padding-left:1.25rem}
li{margin:.25rem 0}
.path{margin-bottom:.75rem;color:var(--muted);font-size:.875rem}
.btn{display:inline-block;margin:.25rem 0 .5rem;padding:.55rem 1rem;border-radius:.375rem;background:var(--primary);color:var(--on-primary);font-weight:500;text-decoration:none}
.btn:hover{opacity:.9}
.figure{margin:0 0 1rem;padding:1rem;border:1px solid var(--border);border-radius:.5rem;background:var(--card);overflow-x:auto}
.diagram{display:block;max-width:100%;min-width:27rem;height:auto;margin:auto}
.diagram path,.diagram circle{fill:none;stroke:var(--fg);stroke-width:1.75}
.diagram path{marker-end:url(#arrow)}
.diagram marker path{fill:var(--fg);stroke:none;marker-end:none}
.diagram text{fill:var(--fg);font-size:15px;text-anchor:middle}
table{border-collapse:collapse;margin:0 0 1.25rem;font-size:.9375rem}
th,td{padding:.35rem 1.5rem .35rem 0;border-bottom:1px solid var(--border);text-align:left;font-weight:400}
th{color:var(--muted);font-size:.875rem}
code{font-family:ui-monospace,monospace;font-size:.9375em;overflow-wrap:anywhere}
.yes{color:var(--yes)}.no{color:var(--no)}
.list{padding:0;list-style:none}
.list li{display:flex;justify-content:space-between;gap:1rem;margin:0;padding:.45rem 0;border-bottom:1px solid var(--border)}
.list span{color:var(--muted);font-size:.875rem;white-space:nowrap}
.next{display:flex;flex-wrap:wrap;justify-content:space-between;gap:.5rem 2rem;margin-top:2.25rem;padding-top:1rem;border-top:1px solid var(--border)}
footer{border-top:1px solid var(--border);color:var(--muted);font-size:.875rem}
footer p{max-width:46rem;margin:auto;padding:1.25rem}
`.trim()
