import { normalizeReadResponse, readAnswerReport } from './scoreReport';
import { request } from './request';

jest.mock('./request', () => ({ request: { post: jest.fn(), get: jest.fn() } }));

const paper = { id: 27, name: '试卷', titleItems: [{ questionItems: [
  { id: 359, moduleType: 3, questionType: 7, partNo: 1, title: '<p>题目一</p>' },
  { id: 360, moduleType: 3, questionType: 7, partNo: 2, title: '题目二' },
] }] };
const detail = { code: 1, response: { paper, answer: { id: 7, userId: null, answerItems: [] }, writings: [], reportMeta: { userId: 1, userName: 'student' } } };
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

test('reads both essays from the report without requiring a grading assignment', async () => {
  request.post.mockResolvedValue({ data: { code: 1, response: { ...detail.response, writings: [
    { id: 15, questionId: 359, score: 0, review: '有效评语', composition: '真实原文\n第二行' },
    { id: 16, questionId: 360, score: null, review: null, composition: '第二篇' },
  ] } } });
  const result = await readAnswerReport(7);
  expect(result.articles[0]).toMatchObject({ score: 0, composition: '真实原文\n第二行', review: '有效评语' });
  expect(result.articles[0]).toMatchObject({ taskName: 'Task 1', prompt: '<p>题目一</p>' });
  expect(result.articles[1]).toMatchObject({ score: null, composition: '第二篇', taskName: 'Task 2' });
  expect(result.reportMeta.userName).toBe('student');
  expect(request.get).not.toHaveBeenCalled();
  expect(request.post).toHaveBeenCalledTimes(1);
});

test('one submitted essay retains the missing part as unavailable', async () => {
  request.post.mockResolvedValue({ data: { code: 1, response: { ...detail.response, writings: [
    { id: 16, questionId: 360, composition: '第二篇', score: 7, review: '评语' }
  ] } } });
  const result = await readAnswerReport(7);
  expect(result.articles[0]).toMatchObject({ questionId: 359, available: false });
  expect(result.articles[1]).toMatchObject({ questionId: 360, available: true, composition: '第二篇' });
});

test('writing failures preserve listening and reading and expose a separate error', async () => {
  request.post.mockResolvedValue({ data: { code: 1, response: { paper, answer: { id: 7, userId: 1, answerItems: [
    { questionId: 1, moduleType: 1, content: 'A', correctAnswer: 'A', score: 1 },
  ] }, writingError: '作文加载失败' } } });
  const result = await readAnswerReport(7);
  expect(result.items).toHaveLength(1);
  expect(result.writingError).toBeTruthy();
});

test('a response without writing data exposes an error rather than treating it as empty', async () => {
  request.post.mockResolvedValue({ data: { code: 1, response: { paper, answer: { id: 7, answerItems: [] } } } });
  const result = await readAnswerReport(7);
  expect(result.writingError).toBeTruthy();
  expect(request.get).not.toHaveBeenCalled();
});

test('a report failure rejects instead of becoming an empty successful report', async () => {
  request.post.mockRejectedValue(new Error('offline'));
  await expect(readAnswerReport(7)).rejects.toThrow('offline');
});
