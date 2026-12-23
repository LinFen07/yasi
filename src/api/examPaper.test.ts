import { getExam } from './examPaper';
import { request } from '@/utils/request';

jest.mock('@/utils/request', () => ({ request: jest.fn() }), { virtual: true });
const mockedRequest = request as jest.MockedFunction<typeof request>;
const rows = Array.from({ length: 10 }, (_, index) => ({
  id: index + 100, examPaperId: index + 1,
  examPaperName: index === 4 ? '模拟试卷2' : index === 5 ? '模拟试题1' : `试卷${index + 1}`,
}));
const page = (items: typeof rows, counts = 10, pageNo = 1) => ({
  code: 1, response: { items, counts, pageNo, pageSize: 5 },
});

beforeEach(() => mockedRequest.mockReset());

test('loads the sixth assignment and all remaining pages even when the server caps page size', async () => {
  mockedRequest.mockResolvedValueOnce(page(rows.slice(0, 5)))
    .mockResolvedValueOnce(page(rows.slice(5), 10, 2));
  const result = await getExam(1);
  expect(result.response.items).toEqual(rows);
  expect(result.response.items.map((row: typeof rows[number]) => row.examPaperName)).toEqual(expect.arrayContaining(['模拟试卷2', '模拟试题1']));
  expect(mockedRequest).toHaveBeenNthCalledWith(2, expect.objectContaining({
    params: { userId: 1, pageNow: 2, pageSize: 100 },
  }));
});

test('continues beyond two pages', async () => {
  mockedRequest.mockResolvedValueOnce(page(rows.slice(0, 4)))
    .mockResolvedValueOnce(page(rows.slice(4, 8), 10, 2))
    .mockResolvedValueOnce(page(rows.slice(8), 10, 3));
  expect((await getExam(1)).response.items).toEqual(rows);
  expect(mockedRequest).toHaveBeenCalledTimes(3);
});

test('empty authorizations finish after one request', async () => {
  mockedRequest.mockResolvedValueOnce(page([], 0));
  expect((await getExam(1)).response.items).toEqual([]);
  expect(mockedRequest).toHaveBeenCalledTimes(1);
});

test('a later network failure does not return a partial successful list', async () => {
  mockedRequest.mockResolvedValueOnce(page(rows.slice(0, 5))).mockRejectedValueOnce(new Error('网络异常'));
  await expect(getExam(1)).rejects.toThrow('网络异常');
});

test('rejects premature empty pages', async () => {
  mockedRequest.mockResolvedValueOnce(page(rows.slice(0, 5))).mockResolvedValueOnce(page([], 10, 2));
  await expect(getExam(1)).rejects.toThrow('试卷列表未完整返回');
});

test('detects a repeated page instead of claiming all assignments loaded', async () => {
  mockedRequest.mockResolvedValue(page(rows.slice(0, 5)));
  await expect(getExam(1)).rejects.toThrow('试卷列表分页异常');
  expect(mockedRequest).toHaveBeenCalledTimes(2);
});

test('business errors and malformed responses are not shown as no authorizations', async () => {
  mockedRequest.mockResolvedValueOnce({ code: 500, message: '查询失败' });
  await expect(getExam(1)).rejects.toThrow('查询失败');
  mockedRequest.mockResolvedValueOnce({ code: 1, response: { items: [], counts: null } });
  await expect(getExam(1)).rejects.toThrow('试卷列表响应异常');
});
