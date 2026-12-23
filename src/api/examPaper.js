import { post, get, deleteRequest } from '@/utils/request'
import axios from 'axios'
import vue from 'vue'
import { saveAs } from 'file-saver'
import { getToken, removeToken } from '@/utils/auth'

const SCORE_CONTENT_TYPE = 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'

async function checkExportError (response) {
  const contentType = (response.headers['content-type'] || response.data.type || '').toLowerCase()
  if (!contentType.includes('application/json')) return

  let error
  try {
    error = JSON.parse(await response.data.text())
  } catch (e) {
    throw new Error('导出失败，请稍后重试')
  }
  if (error.code === 401) {
    removeToken()
    vue.prototype.$$router.push({ path: '/login' })
  }
  throw new Error(error.message || '导出失败')
}

function scoreFileName (disposition, paperId) {
  const match = /filename\*=UTF-8''([^;]+)/i.exec(disposition) || /filename="?([^";]+)"?/i.exec(disposition)
  if (!match) return `成绩_${paperId}.xlsx`
  const name = match[1].trim().replace(/^"|"$/g, '')
  try {
    return decodeURIComponent(name)
  } catch (e) {
    return name
  }
}

export default {
  pageList: query => post('/api/admin/exam/paper/page', query),
  exportPaperScores: async paperId => {
    const headers = { 'request-ajax': true }
    const token = getToken()
    if (token) headers.Authorization = `Bearer ${token}`

    let response
    try {
      response = await axios.request({
        baseURL: process.env.VUE_APP_URL,
        url: '/api/admin/studentScore/export',
        method: 'get',
        params: { paperId },
        responseType: 'blob',
        withCredentials: true,
        timeout: 60000,
        headers
      })
    } catch (error) {
      if (error.response) await checkExportError(error.response)
      throw new Error(error.code === 'ECONNABORTED' ? '导出超时，请稍后重试' : '导出失败，请检查网络后重试')
    }

    // 失败也可能是 HTTP 200，先识别 JSON，再保存 Excel 二进制。
    await checkExportError(response)
    const contentType = (response.headers['content-type'] || response.data.type || '').toLowerCase()
    if (!contentType.includes(SCORE_CONTENT_TYPE) || !response.data.size) {
      throw new Error('导出失败，服务器未返回有效的成绩文件')
    }
    saveAs(response.data, scoreFileName(response.headers['content-disposition'] || '', paperId))
  },
  taskExamPage: query => post('/api/admin/exam/paper/taskExamPage', query),
  edit: query => post('/api/admin/exam/paper/edit', query),
  select: id => post('/api/admin/exam/paper/select/' + id),
  deletePaper: id => post('/api/admin/exam/paper/delete/' + id),
  addAudio: (audioPath, examId) => post(`/api/admin/exam/paper/addAudio?audioPath=${audioPath}&examId=${examId}`),
  // 解绑试卷听力（后端接口待实现，URL 以实际为准）
  removeAudio: (examId) => post(`/api/admin/exam/paper/removeAudio?examId=${examId}`),
  allIdAndName: () => get('/api/admin/file/allIdAndName'),
  uploadAudioFile: params => post('/api/admin/file/uploadAudioFile', params),
  allPaper: () => post('/api/admin/exam/paper/allIdAndName'),
  grantPaperToTeacher: (examPaperId, userId) => post(`/api/admin/teacherAssignment/insert?examPaperId=${examPaperId}&userId=${userId}`),
  findList: (pageNow, pageSize) => get(`/api/admin/examassignment/page?pageNow=${pageNow}&pageSize=${pageSize}`),
  // 授权学生试卷
  save: (params) => post(`/api/admin/examassignment/add`, params),
  // 取消授权学生试卷
  delete: (id) => deleteRequest(`/api/admin/examassignment/${id}`),
  // 教师授权试卷列表
  teacherList: (pageNo, pageSize, type) => post(`/api/admin/teacherAssignment/pageList?pageNo=${pageNo}&pageSize=${pageSize}&type=${type}`),
  // 授权教师试卷
  insertTeacherAssignment: (examPaperId, userId) => post(`/api/admin/teacherAssignment/insert?examPaperId=${examPaperId}&userId=${userId}`),
  // 评阅老师授权弹窗：分页查询可授权的考生试卷（新接口）
  teacherGrantPage: (teacherId, pageNo, pageSize, params) =>
    post(`/api/admin/teacherAssignment/grantPage?teacherId=${teacherId}&pageNo=${pageNo}&pageSize=${pageSize}`, params || {}),
  // 评阅老师批量试卷授权（新接口）
  batchGrantTeacherAssignment: (teacherId, examAssignmentIds) =>
    post(`/api/admin/teacherAssignment/batchGrant?teacherId=${teacherId}`, { examAssignmentIds }),
  // 评阅老师已授权试卷分页（新接口）
  teacherAssignedPage: (teacherId, pageNo, pageSize, params) =>
    post(`/api/admin/teacherAssignment/assignedPage?teacherId=${teacherId}&pageNo=${pageNo}&pageSize=${pageSize}`, params || {}),
  // 取消授权教师试卷
  // deleteTeacherAssignment: (id) => deleteRequest(`/api/admin/teacherAssignment/delete/${id}`),
  deleteByUserIdAndExamPaperId: (examPaperId, userId) => deleteRequest(`/api/admin/teacherAssignment/deleteByUserIdAndExamPaperId?examPaperId=${examPaperId}&userId=${userId}`),
  // 试卷是否授权？
  isAssign: (examPaperId, userId) => get(`/api/admin/teacherAssignment/isAssign?examPaperId=${examPaperId}&userId=${userId}`),
  // 字典
  findByType: (type) => get(`/api/admin/dict/type/${type}`),
  // 分页查询上传文件列表
  uploadFileList: (pageNo, pageSize, params) => post(`/api/admin/file/uploadFileList?pageNo=${pageNo}&pageSize=${pageSize}`, params),
  getAudioStreamUrl: id => `/api/admin/file/stream/${id}`
}
