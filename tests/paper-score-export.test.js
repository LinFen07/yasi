const assert = require('node:assert/strict')
const fs = require('node:fs')
const path = require('node:path')
const vm = require('node:vm')
const { test } = require('node:test')
const babel = require('@babel/core')
const compiler = require('vue-template-compiler')
const Vue = require('vue')

const XLSX = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
const sourceCache = new Map()

function setup (respond) {
  const requests = []
  const downloads = []
  const redirects = []
  const messages = []
  const storage = new Map([['adminToken', 'admin-test-token']])
  const cache = new Map()
  const dependencies = {
    axios: { request: async query => { requests.push(query); return respond(query) } },
    'file-saver': { saveAs: (blob, name) => downloads.push({ blob, name }) },
    vue: { prototype: { $$router: { push: route => redirects.push(route.path) } } },
    vuex: require('vuex'),
    '@/components/Pagination': {}
  }

  function load (filename) {
    if (cache.has(filename)) return cache.get(filename).exports
    if (!sourceCache.has(filename)) {
      const source = fs.readFileSync(path.join(__dirname, '..', filename), 'utf8')
      const script = filename.endsWith('.vue') ? compiler.parseComponent(source).script.content : source
      sourceCache.set(filename, babel.transformSync(script, {
        babelrc: false,
        configFile: false,
        plugins: ['@babel/plugin-transform-modules-commonjs']
      }).code)
    }
    const module = { exports: {} }
    cache.set(filename, module)
    vm.runInNewContext(sourceCache.get(filename), {
      module,
      exports: module.exports,
      require: name => {
        if (Object.prototype.hasOwnProperty.call(dependencies, name)) return dependencies[name]
        if (name.startsWith('@/')) return load(`src/${name.slice(2)}.js`)
        throw new Error(`Unexpected dependency: ${name}`)
      },
      process: { env: { VUE_APP_URL: '/backend' } },
      localStorage: {
        getItem: key => storage.get(key) || null,
        removeItem: key => storage.delete(key)
      },
      Blob
    }, { filename })
    return module.exports
  }

  function page () {
    const component = load('src/views/exam/paper/list.vue').default
    const instance = {
      ...component.data.call({}),
      $set: Vue.set,
      $delete: Vue.delete,
      $message: {
        success: text => messages.push({ type: 'success', text }),
        error: text => messages.push({ type: 'error', text })
      }
    }
    instance.exportScores = row => component.methods.handleExportScores.call(instance, row)
    return instance
  }

  return { load, page, requests, downloads, redirects, messages, storage }
}

function excelResponse (disposition = '') {
  return {
    status: 200,
    headers: { 'content-type': XLSX, 'content-disposition': disposition },
    data: new Blob([new Uint8Array([0x50, 0x4b, 3, 4, 0, 255])], { type: XLSX })
  }
}

function jsonResponse (code, message, status = 200) {
  return {
    status,
    headers: { 'content-type': 'application/json;charset=UTF-8' },
    data: new Blob([JSON.stringify({ code, message, response: null })], { type: 'application/json' })
  }
}

test('exports original Excel bytes with admin token and the UTF-8 filename', async () => {
  const response = excelResponse("attachment; filename=old.xlsx; filename*=UTF-8''%E6%A8%A1%E8%80%832_%E6%88%90%E7%BB%A9_20261202104500.xlsx")
  const app = setup(() => response)
  await app.load('src/api/examPaper.js').default.exportPaperScores(33)
  const query = app.requests[0]
  assert.equal(query.url, '/api/admin/studentScore/export')
  assert.equal(query.method, 'get')
  assert.equal(query.params.paperId, 33)
  assert.equal(query.responseType, 'blob')
  assert.equal(query.headers.Authorization, 'Bearer admin-test-token')
  assert.equal(query.baseURL, '/backend')
  assert.equal(query.withCredentials, true)
  assert.equal(app.downloads.length, 1)
  assert.equal(app.downloads[0].name, '模考2_成绩_20261202104500.xlsx')
  assert.deepEqual(new Uint8Array(await app.downloads[0].blob.arrayBuffer()), new Uint8Array([0x50, 0x4b, 3, 4, 0, 255]))
})

test('uses plain, missing and malformed filenames without losing a valid download', async () => {
  for (const [header, expected] of [
    ['attachment; filename="%E6%88%90%E7%BB%A9.xlsx"', '成绩.xlsx'],
    ['', '成绩_33.xlsx'],
    ["attachment; filename*=UTF-8''100%_scores.xlsx", '100%_scores.xlsx']
  ]) {
    const app = setup(() => excelResponse(header))
    await app.load('src/api/examPaper.js').default.exportPaperScores(33)
    assert.equal(app.downloads[0].name, expected)
  }
})

test('HTTP 200 JSON errors reject with the backend message and never download', async () => {
  const app = setup(() => jsonResponse(500, '该试卷暂无考生数据，无法导出'))
  await assert.rejects(app.load('src/api/examPaper.js').default.exportPaperScores(33), { message: '该试卷暂无考生数据，无法导出' })
  assert.equal(app.downloads.length, 0)
})

test('expired login redirects and clears token; missing permission preserves login', async () => {
  for (const [code, message] of [[401, '用户未登录'], [502, '用户没有权限访问']]) {
    const app = setup(() => jsonResponse(code, message))
    await assert.rejects(app.load('src/api/examPaper.js').default.exportPaperScores(33), { message })
    assert.equal(app.downloads.length, 0)
    assert.deepEqual(app.redirects, code === 401 ? ['/login'] : [])
    assert.equal(app.storage.has('adminToken'), code !== 401)
  }
})

test('HTTP errors also show a JSON blob message without downloading', async () => {
  const app = setup(() => Promise.reject(Object.assign(new Error('Request failed'), {
    response: jsonResponse(500, '试卷不存在或已删除', 404)
  })))
  await assert.rejects(app.load('src/api/examPaper.js').default.exportPaperScores(33), { message: '试卷不存在或已删除' })
  assert.equal(app.downloads.length, 0)
})

test('invalid JSON, HTML, empty files and HTTP failures never become Excel downloads', async () => {
  for (const response of [
    { status: 200, headers: { 'content-type': 'application/json' }, data: new Blob(['invalid JSON']) },
    { status: 200, headers: { 'content-type': 'text/html' }, data: new Blob(['<html>login</html>']) },
    { ...excelResponse(), data: new Blob([], { type: XLSX }) },
    { ...excelResponse(), status: 500 }
  ]) {
    const app = setup(() => response.status >= 400
      ? Promise.reject(Object.assign(new Error('Request failed'), { response }))
      : response)
    await assert.rejects(app.load('src/api/examPaper.js').default.exportPaperScores(33))
    assert.equal(app.downloads.length, 0)
  }
})

test('network failure and timeout reject without downloading', async () => {
  for (const error of [new Error('Network Error'), { code: 'ECONNABORTED', message: 'timeout' }]) {
    const app = setup(() => Promise.reject(error))
    await assert.rejects(app.load('src/api/examPaper.js').default.exportPaperScores(33))
    assert.equal(app.downloads.length, 0)
  }
})

test('row export blocks duplicate clicks and supports independent concurrent papers', async () => {
  const pending = []
  const app = setup(() => new Promise(resolve => pending.push(resolve)))
  const page = app.page()
  const first = page.exportScores({ id: 33 })
  assert.equal(page.exportingPaperIds[33], true)
  await page.exportScores({ id: 33 })
  const second = page.exportScores({ id: 34 })
  assert.equal(app.requests.length, 2)
  assert.equal(page.exportingPaperIds[34], true)
  pending[0](excelResponse())
  await first
  assert.equal(page.exportingPaperIds[33], undefined)
  assert.equal(page.exportingPaperIds[34], true)
  pending[1](excelResponse())
  await second
  assert.equal(page.exportingPaperIds[34], undefined)
  assert.equal(app.downloads.length, 2)
  assert.equal(app.messages.filter(message => message.type === 'success').length, 2)
})

test('row failure shows one backend message, clears loading and allows retry', async () => {
  let attempts = 0
  const app = setup(() => ++attempts === 1 ? jsonResponse(500, '该试卷暂无考生数据，无法导出') : excelResponse())
  const page = app.page()
  await page.exportScores({ id: 33 })
  assert.equal(page.exportingPaperIds[33], undefined)
  assert.deepEqual(app.messages, [{ type: 'error', text: '该试卷暂无考生数据，无法导出' }])
  assert.equal(app.downloads.length, 0)
  await page.exportScores({ id: 33 })
  assert.equal(app.downloads.length, 1)
  assert.equal(page.exportingPaperIds[33], undefined)
})
