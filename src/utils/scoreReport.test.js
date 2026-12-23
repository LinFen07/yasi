import { normalizeReadResponse, readAnswerReport } from './scoreReport';
import { request } from './request';

jest.mock('./request', () => ({ request: { post: jest.fn(), get: jest.fn() } }));

const paper = { id: 27, name: '试卷', titleItems: [{ questionItems: [
  { id: 359, moduleType: 3, questionType: 7, partNo: 1, title: '<p>题目一</p>' },
  { id: 360, moduleType: 3, questionType: 7, partNo: 2, title: '题目二' },
] }] };
const detail = { code: 1, response: { paper, answer: { id: 7, userId: null, answerItems: [] } } };
const response = (value) => ({ data: { code: 1, response: value } });

beforeEach(() => {
  jest.resetAllMocks();
  localStorage.setItem('userId', '7');
  request.post.mockImplementation(async (url) => url.includes('/read/')
    ? { data: detail }
    : response({ list: [{ id: 7, userId: 1, examPaperId: 27 }], total: 1 }));
  request.get.mockResolvedValue(response({ items: [], counts: 0 }));
});

test('preserves pending versus zero and matches numeric/string question IDs', () => {
  const result = normalizeReadResponse({ paper, answer: { answerItems: [
    { questionId: '359', content: 'First\n<img src=x>', score: null },
    { questionId: 360, content: 'Second', score: '0', review: '需改进' },
  ] } });
  expect(result.articles).toHaveLength(2);
  expect(result.articles[0]).toMatchObject({ questionId: 359, composition: 'First\n<img src=x>', score: null, taskName: 'Task 1' });
  expect(result.articles[1]).toMatchObject({ score: 0, review: '需改进', taskName: 'Task 2' });
});

test('preserves literal text in direct compositions', () => {
  expect(normalizeReadResponse({ compositions: ['a\n<b>literal</b>'] }).articles[0].composition).toBe('a\n<b>literal</b>');
});

test('loads current grades across pages and never matches another student or paper', async () => {
  request.get.mockImplementation(async (_, { params }) => response(params.pageNow === 1 ? {
    items: [{ id: 91, studentId: 2, paperId: 27, questionId: 359, score: 9, review: '其他学生', composition: 'wrong' }], counts: 3,
  } : params.pageNow === 2 ? {
    items: [{ id: 92, studentId: 1, paperId: 28, questionId: 359, score: 8, composition: 'wrong paper' }], counts: 3,
  } : { items: [{ id: 15, studentId: 1, paperId: 27, questionId: 359, score: 0, review: '有效评语', composition: '真实原文\n第二行' }], counts: 3 }));
  const result = await readAnswerReport(7);
  expect(result.articles[0]).toMatchObject({ score: 0, composition: '真实原文\n第二行', review: '有效评语' });
  expect(result.articles[1].score).toBeNull();
  expect(request.get).toHaveBeenCalledTimes(3);
  expect(request.get.mock.calls[0][1].params.userId).toBe(7);
});

test('resolves student from later report pages after direct refresh', async () => {
  request.post.mockImplementation(async (url, params) => url.includes('/read/') ? { data: detail } : response({
    list: params.pageIndex === 1 ? [{ id: 8, userId: 2, examPaperId: 27 }] : [{ id: 7, userId: 1, examPaperId: 27 }], total: 2,
  }));
  const result = await readAnswerReport('7');
  expect(result.reportMeta.userId).toBe(1);
  expect(request.post).toHaveBeenCalledTimes(3);
});

test('writing failures preserve listening and reading and expose a separate error', async () => {
  request.post.mockResolvedValue({ data: { code: 1, response: { paper, answer: { id: 7, userId: 1, answerItems: [
    { questionId: 1, moduleType: 1, content: 'A', correctAnswer: 'A', score: 1 },
  ] } } } });
  request.get.mockRejectedValue(new Error('offline'));
  const result = await readAnswerReport(7);
  expect(result.items).toHaveLength(1);
  expect(result.writingError).toBeTruthy();
});

test('missing identity does not query essays or use a name as identity', async () => {
  request.post.mockImplementation(async (url) => url.includes('/read/') ? { data: detail } : response({ list: [], total: 0 }));
  const result = await readAnswerReport(7);
  expect(result.writingError).toBeTruthy();
  expect(request.get).not.toHaveBeenCalled();
});

test('a report failure rejects instead of becoming an empty successful report', async () => {
  request.post.mockRejectedValue(new Error('offline'));
  await expect(readAnswerReport(7)).rejects.toThrow('offline');
});
