/**
 * pages.ts — Builds the static pages for search engines and visitors without
 * a project yet. Crawlers of AI services do not run JavaScript, so everything
 * is finished HTML.
 */

import type { AutomatonType } from '../lib/automatonTypes'
import { EXERCISES } from '../lib/exercises'
import type { Exercise } from '../lib/exercises'
import { drawAutomaton, escapeHtml as esc } from './diagram'
import { EXAMPLES } from './examples'
import type { Lang } from './examples'
import { EXERCISE_PAGES } from './exercisePages'
import { STYLE } from './style'
import { EXERCISE_LIST, HUB, TOPICS } from './topics'

export const ORIGIN = 'https://www.stateflow.top'
/** Change together with the texts; search engines ignore dates that are always new. */
export const UPDATED = '2026-12-25'

export interface Page {
  /** Address without the leading slash. */
  path: string
  lang: Lang
  /** Address of the same page in the other language. */
  other: string
  title: string
  description: string
  html: string
}

const TYPES: AutomatonType[] = ['DFA', 'NFA', 'PDA', 'TM']
const LANGS: Lang[] = ['de', 'en']
const otherLang = (lang: Lang): Lang => (lang === 'de' ? 'en' : 'de')

const UI = {
  de: {
    editor: '/',
    openEditor: 'Editor öffnen',
    openExample: 'Beispiel im Editor öffnen',
    solve: 'Aufgabe im Editor lösen',
    basics: 'Grundlagen',
    exercises: 'Aufgaben',
    otherLang: 'English',
    example: 'Beispiel',
    diagram: 'Zustandsdiagramm',
    word: 'Wort',
    input: 'Eingabe',
    output: 'Ausgabe',
    result: 'Ergebnis',
    accepted: 'akzeptiert',
    rejected: 'abgelehnt',
    approach: 'Ansatz',
    testWords: 'Testwörter',
    testIntro: 'Mit diesen Wörtern prüft Stateflow deine Lösung:',
    head: { start: 'Der Kopf muss am Ende auf dem ersten Zeichen der Ausgabe stehen.', end: 'Der Kopf muss am Ende auf dem letzten Zeichen der Ausgabe stehen.' },
    more: (name: string) => `Mehr zum Thema: ${name}`,
    exercisesFor: (name: string) => `Aufgaben: ${name}`,
    typesHeading: 'Die vier Automatentypen',
    allExercises: 'Alle 37 Aufgaben',
    steps: {
      heading: 'So funktioniert der Editor',
      list: [
        'Doppelklick auf die Fläche legt einen Zustand an, Ziehen vom Rand eines Zustands einen Übergang.',
        'Unter „Testfälle“ trägst du Wörter ein, die akzeptiert oder abgelehnt werden sollen.',
        '„Alle testen“ prüft alle Wörter, „Simulieren“ zeigt die Berechnung Schritt für Schritt.',
      ],
    },
    difficulty: { leicht: 'leicht', mittel: 'mittel', schwer: 'schwer' },
    exerciseTitle: (type: string, title: string) => `${type}-Aufgabe: ${title}`,
    exerciseDescription: (type: string, title: string, count: number) =>
      `${title}: Übungsaufgabe zum Thema ${type} mit Ansatz und ${count} Testwörtern. Im Browser zeichnen und sofort prüfen lassen.`,
    credit: 'Entwickelt von',
    and: 'und',
    source: 'Quellcode',
  },
  en: {
    editor: '/?lang=en',
    openEditor: 'Open the editor',
    openExample: 'Open this example in the editor',
    solve: 'Solve it in the editor',
    basics: 'Basics',
    exercises: 'Exercises',
    otherLang: 'Deutsch',
    example: 'Example',
    diagram: 'State diagram',
    word: 'Word',
    input: 'Input',
    output: 'Output',
    result: 'Result',
    accepted: 'accepted',
    rejected: 'rejected',
    approach: 'Approach',
    testWords: 'Test words',
    testIntro: 'Stateflow checks your solution with these words:',
    head: { start: 'At the end, the head must be on the first symbol of the output.', end: 'At the end, the head must be on the last symbol of the output.' },
    more: (name: string) => `More about this topic: ${name}`,
    exercisesFor: (name: string) => `Exercises: ${name}`,
    typesHeading: 'The four types of automata',
    allExercises: 'All 37 exercises',
    steps: {
      heading: 'How the editor works',
      list: [
        'Double-click the canvas to add a state. Drag from the edge of a state to add a transition.',
        'Under “Test cases”, enter words that should be accepted or rejected.',
        '“Test all” checks all words, and “Simulate” shows the computation step by step.',
      ],
    },
    difficulty: { leicht: 'easy', mittel: 'medium', schwer: 'hard' },
    exerciseTitle: (type: string, title: string) => `${type} exercise: ${title}`,
    exerciseDescription: (type: string, title: string, count: number) =>
      `${title}: ${type} practice exercise with an approach and ${count} test words. Draw it in your browser and check it right away.`,
    credit: 'Made by',
    and: 'and',
    source: 'Source code',
  },
}

const AUTHOR = {
  '@type': 'Person',
  name: 'Lukas Sommer',
  url: 'https://sommer-lukas.github.io/',
  sameAs: ['https://github.com/Sommer-Lukas', 'https://www.linkedin.com/in/sommer-lukas/'],
}

const topicPath = (type: AutomatonType, lang: Lang) => (lang === 'en' ? 'en/' : '') + TOPICS[type][lang].slug
const exercisePath = (id: string, lang: Lang) => `${EXERCISE_LIST[lang].slug}/${EXERCISE_PAGES[id]![lang].slug}`
const exerciseName = (e: Exercise, lang: Lang) => (lang === 'en' ? EXERCISE_PAGES[e.id]!.en.title : e.title)

const link = (path: string, text: string) => `<a href="/${path}">${esc(text)}</a>`
const button = (href: string, text: string) => `<p><a class="btn" href="${href}">${esc(text)}</a></p>`
const paragraphs = (texts: string[]) => texts.map((t) => `<p>${esc(t)}</p>`).join('\n')
const list = (items: string[]) => `<ul>${items.map((i) => `<li>${esc(i)}</li>`).join('')}</ul>`

interface Draft {
  path: string
  lang: Lang
  other: string
  title: string
  description: string
  body: string
  /** Pages above this one, from the top. */
  parents: { path: string; name: string }[]
  name: string
  type: 'WebPage' | 'CollectionPage' | 'LearningResource'
  extra?: object
}

/** JSON inside a script element must not be able to close it. */
const json = (data: object) => JSON.stringify(data).replace(/</g, '\\u003c')

function layout({ path, lang, other, title, description, body, parents, name, type, extra }: Draft): Page {
  const ui = UI[lang]
  const url = `${ORIGIN}/${path}`
  const fullTitle = title.length > 48 ? title : `${title} | Stateflow`
  const [de, en] = lang === 'de' ? [path, other] : [other, path]
  const data = {
    '@context': 'https://schema.org',
    '@graph': [
      {
        '@type': type,
        name,
        description,
        url,
        inLanguage: lang,
        dateModified: UPDATED,
        isAccessibleForFree: true,
        author: AUTHOR,
        isPartOf: { '@type': 'WebSite', name: 'Stateflow', url: `${ORIGIN}/` },
        ...extra,
      },
      ...(parents.length
        ? [
            {
              '@type': 'BreadcrumbList',
              itemListElement: [...parents, { path, name }].map((p, i) => ({
                '@type': 'ListItem',
                position: i + 1,
                name: p.name,
                item: `${ORIGIN}/${p.path}`,
              })),
            },
          ]
        : []),
    ],
  }
  const html = `<!doctype html>
<html lang="${lang}">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>${esc(fullTitle)}</title>
<meta name="description" content="${esc(description)}">
<link rel="canonical" href="${url}">
<link rel="alternate" hreflang="de" href="${ORIGIN}/${de}">
<link rel="alternate" hreflang="en" href="${ORIGIN}/${en}">
<link rel="alternate" hreflang="x-default" href="${ORIGIN}/${en}">
<link rel="icon" href="/Stateflow-logo.ico">
<meta property="og:type" content="website">
<meta property="og:site_name" content="Stateflow">
<meta property="og:locale" content="${lang === 'de' ? 'de_DE' : 'en_US'}">
<meta property="og:title" content="${esc(title)}">
<meta property="og:description" content="${esc(description)}">
<meta property="og:url" content="${url}">
<meta property="og:image" content="${ORIGIN}/og-${lang}.png">
<meta property="og:image:width" content="1200">
<meta property="og:image:height" content="630">
<meta name="twitter:card" content="summary_large_image">
<script>try{var t=localStorage.theme;if(t==='dark'||(!t&&matchMedia('(prefers-color-scheme: dark)').matches))document.documentElement.classList.add('dark')}catch(e){}</script>
<style>${STYLE}</style>
<script type="application/ld+json">${json(data)}</script>
</head>
<body>
<header class="bar"><nav>
<a class="home" href="/${HUB[lang].slug}">Stateflow</a>
${link(EXERCISE_LIST[lang].slug, ui.exercises)}
<a href="${ui.editor}">${ui.openEditor}</a>
<a class="lang" href="/${other}" lang="${otherLang(lang)}" hreflang="${otherLang(lang)}">${ui.otherLang}</a>
</nav></header>
<main>
${parents.length ? `<p class="path">${parents.map((p) => link(p.path, p.name)).join(' / ')}</p>` : ''}
${body}
</main>
<footer><p>${ui.credit} <a rel="author" href="https://sommer-lukas.github.io/">Lukas Sommer</a> · <a href="https://github.com/Sommer-Lukas">GitHub</a> · <a href="https://www.linkedin.com/in/sommer-lukas/">LinkedIn</a> · <a href="https://github.com/Sommer-Lukas/ti-tutor">${ui.source}</a></p></footer>
</body>
</html>
`
  return { path, lang, other, title: fullTitle, description, html }
}

const exerciseItems = (exercises: Exercise[], lang: Lang) =>
  `<ul class="list">${exercises
    .map((e) => `<li>${link(exercisePath(e.id, lang), exerciseName(e, lang))}<span>${UI[lang].difficulty[e.difficulty]}</span></li>`)
    .join('\n')}</ul>`

const home = (lang: Lang) => ({ path: HUB[lang].slug, name: UI[lang].basics })

function hubPage(lang: Lang): Page {
  const { slug, title, description, heading, intro } = HUB[lang]
  const ui = UI[lang]
  const body = `<h1>${esc(heading)}</h1>
${paragraphs(intro)}
${button(ui.editor, ui.openEditor)}
<h2>${ui.typesHeading}</h2>
${TYPES.map((type) => {
  const topic = TOPICS[type][lang]
  return `<h3>${link(topicPath(type, lang), topic.short)}</h3>\n<p>${esc(topic.intro[0]!)}</p>`
}).join('\n')}
<h2>${ui.steps.heading}</h2>
${list(ui.steps.list)}
<h2>${ui.exercises}</h2>
<p>${esc(EXERCISE_LIST[lang].intro)}</p>
<p>${link(EXERCISE_LIST[lang].slug, ui.allExercises)}</p>`
  return layout({ path: slug, lang, other: HUB[otherLang(lang)].slug, title, description, body, parents: [], name: heading, type: 'WebPage' })
}

function topicPage(type: AutomatonType, lang: Lang): Page {
  const topic = TOPICS[type][lang]
  const ui = UI[lang]
  const example = EXAMPLES[type]
  const isTM = type === 'TM'
  const rows = example.words
    .map(([input, expected]) =>
      typeof expected === 'string'
        ? `<tr><td><code>${input}</code></td><td><code>${expected}</code></td></tr>`
        : `<tr><td><code>${input}</code></td><td class="${expected ? 'yes' : 'no'}">${expected ? ui.accepted : ui.rejected}</td></tr>`,
    )
    .join('')
  const parameter = lang === 'de' ? 'beispiel' : 'example'
  const body = `<h1>${esc(topic.heading)}</h1>
${paragraphs(topic.intro)}
<h2>${ui.example}: ${esc(example.name[lang])}</h2>
<div class="figure">${drawAutomaton(type, example.states, example.transitions, `${ui.diagram}: ${example.name[lang]}`)}</div>
${paragraphs(topic.example)}
<table><thead><tr><th scope="col">${isTM ? ui.input : ui.word}</th><th scope="col">${isTM ? ui.output : ui.result}</th></tr></thead><tbody>${rows}</tbody></table>
${button(`/?${parameter}=${example.key[lang]}`, ui.openExample)}
${topic.sections
  .map((s) => `<h2>${esc(s.heading)}</h2>\n${paragraphs(s.paragraphs ?? [])}${s.list ? list(s.list) : ''}`)
  .join('\n')}
<h2>${esc(ui.exercisesFor(topic.short))}</h2>
${exerciseItems(EXERCISES.filter((e) => e.type === type), lang)}`
  return layout({
    path: topicPath(type, lang),
    lang,
    other: topicPath(type, otherLang(lang)),
    title: topic.title,
    description: topic.description,
    body,
    parents: [home(lang)],
    name: topic.short,
    type: 'WebPage',
  })
}

function listPage(lang: Lang): Page {
  const { slug, title, description, heading, intro } = EXERCISE_LIST[lang]
  const body = `<h1>${esc(heading)}</h1>
<p>${esc(intro)}</p>
${TYPES.map((type) => `<h2>${esc(TOPICS[type][lang].short)}</h2>\n${exerciseItems(EXERCISES.filter((e) => e.type === type), lang)}`).join('\n')}`
  return layout({
    path: slug,
    lang,
    other: EXERCISE_LIST[otherLang(lang)].slug,
    title,
    description,
    body,
    parents: [home(lang)],
    name: UI[lang].exercises,
    type: 'CollectionPage',
  })
}

function exercisePage(exercise: Exercise, lang: Lang): Page {
  const ui = UI[lang]
  const text = EXERCISE_PAGES[exercise.id]!
  const topic = TOPICS[exercise.type][lang]
  const name = exerciseName(exercise, lang)
  const isTM = exercise.testCases.some((t) => t.expectedOutput !== undefined)
  // The examples of the description are left out, the table below shows more of them.
  const task =
    lang === 'en' ? [text.en.task] : exercise.description.split('\n\n').filter((p) => !p.startsWith('Beispiel:'))
  const rows = exercise.testCases
    .map(({ input, expectedAccepted, expectedOutput }) => {
      const result = `<td class="${expectedAccepted ? 'yes' : 'no'}">${expectedAccepted ? ui.accepted : ui.rejected}</td>`
      const output = isTM ? `<td>${expectedOutput === undefined ? '' : `<code>${esc(expectedOutput)}</code>`}</td>` : ''
      return `<tr><td><code>${esc(input || 'ε')}</code></td>${output}${result}</tr>`
    })
    .join('')
  const headEnd = exercise.testCases[0]!.tmHeadEnd
  const siblings = EXERCISES.filter((e) => e.type === exercise.type)
  const index = siblings.indexOf(exercise)
  const [previous, next] = [siblings[index - 1], siblings[index + 1]]
  const neighbour = (e: Exercise | undefined, before: string, after: string) =>
    e ? `<a href="/${exercisePath(e.id, lang)}">${before}${esc(exerciseName(e, lang))}${after}</a>` : ''
  const body = `<h1>${esc(name)}</h1>
<p class="path">${esc(topic.short)}, ${ui.difficulty[exercise.difficulty]}</p>
${paragraphs(task)}
${button(`/?${lang === 'de' ? 'aufgabe' : 'exercise'}=${exercise.id}`, ui.solve)}
<h2>${ui.approach}</h2>
<p>${esc(text[lang].approach)}</p>
<h2>${ui.testWords}</h2>
<p>${headEnd === 'start' || headEnd === 'end' ? `${ui.head[headEnd]} ` : ''}${ui.testIntro}</p>
<table><thead><tr><th scope="col">${isTM ? ui.input : ui.word}</th>${isTM ? `<th scope="col">${ui.output}</th>` : ''}<th scope="col">${ui.result}</th></tr></thead><tbody>${rows}</tbody></table>
<p>${link(topicPath(exercise.type, lang), ui.more(topic.short))}</p>
<div class="next">${neighbour(previous, '← ', '')}${neighbour(next, '', ' →')}</div>`
  return layout({
    path: exercisePath(exercise.id, lang),
    lang,
    other: exercisePath(exercise.id, otherLang(lang)),
    title: ui.exerciseTitle(topic.short, name),
    description: ui.exerciseDescription(topic.short, name, exercise.testCases.length),
    body,
    parents: [home(lang), { path: EXERCISE_LIST[lang].slug, name: ui.exercises }],
    name,
    type: 'LearningResource',
    extra: { learningResourceType: lang === 'de' ? 'Übungsaufgabe' : 'Exercise', teaches: topic.short },
  })
}

export const buildPages = (): Page[] =>
  LANGS.flatMap((lang) => [
    hubPage(lang),
    ...TYPES.map((type) => topicPage(type, lang)),
    listPage(lang),
    ...EXERCISES.map((e) => exercisePage(e, lang)),
  ])

/** Linked from the editor, so they are stored for use without internet. */
export const offlinePaths = () => LANGS.flatMap((lang) => [HUB[lang].slug, EXERCISE_LIST[lang].slug, ...TYPES.map((type) => topicPath(type, lang))])

export const notFoundPage = () => `<!doctype html>
<html lang="de">
<head>
<meta charset="UTF-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<meta name="robots" content="noindex">
<title>Seite nicht gefunden | Stateflow</title>
<link rel="icon" href="/Stateflow-logo.ico">
<style>${STYLE}</style>
</head>
<body>
<main>
<h1>Diese Seite gibt es nicht</h1>
<p>${link('', 'Zum Editor')} · ${link(HUB.de.slug, 'Grundlagen')} · ${link(EXERCISE_LIST.de.slug, 'Aufgaben')}</p>
<p lang="en">This page does not exist. ${link(HUB.en.slug, 'Go to the English overview')}</p>
</main>
</body>
</html>
`

export function buildSitemap(pages: Page[]): string {
  const entry = (path: string, alternates = '') =>
    `<url><loc>${ORIGIN}/${path}</loc><lastmod>${UPDATED}</lastmod>${alternates}</url>`
  const alternate = (lang: Lang, path: string) =>
    `<xhtml:link rel="alternate" hreflang="${lang}" href="${ORIGIN}/${path}"/>`
  return `<?xml version="1.0" encoding="UTF-8"?>
<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9" xmlns:xhtml="http://www.w3.org/1999/xhtml">
${[entry(''), ...pages.map((p) => entry(p.path, alternate(p.lang, p.path) + alternate(otherLang(p.lang), p.other)))].join('\n')}
</urlset>
`
}

export const ROBOTS = `User-agent: *
Allow: /

Sitemap: ${ORIGIN}/sitemap.xml
`
