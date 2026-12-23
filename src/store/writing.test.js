import { getEssayListFromServer, getJudgeStatsFromServer } from './tasks';
import { request } from '../utils';
jest.mock('axios', () => ({}));

jest.mock('../utils', () => ({ request: { get: jest.fn() }, isAuthError: () => false }));

test('reads counts and real names, and uses the backend grading-state rule including zero scores', async () => {
  request.get.mockResolvedValue({ data: { code: 1, response: {
    items: [
      { id: 457, questionId: 577, score: 0, review: '继续努力', realName: '张三', userName: '202621754302' },
      { id: 458, score: 6, review: '  \n ' },
      { id: 459, review: '只有评语' }
    ], counts: 276, pageNo: 2, pageSize: 10
  } } });
  const result = await getEssayListFromServer(7, 2, 10, {
    paperName: ' 模考2 ', studentName: ' 张三 ', status: '未评阅'
  })(jest.fn());
  expect(request.get).toHaveBeenCalledWith('/api/teacher/exam/paper/allIdAndJudge', {
    params: { userId: 7, pageNow: 2, pageSize: 10, paperName: '模考2', studentName: '张三', status: '未评阅' }
  });
  expect(result.total).toBe(276);
  expect(result.pageNow).toBe(2);
  expect(result.dataList[0]).toMatchObject({ id: 457, studentName: '张三', userName: '202621754302', status: '已阅' });
  expect(result.dataList[1].status).toBe('未阅');
  expect(result.dataList[2].status).toBe('未阅');
});

test('reads all three statistics for the logged-in teacher', async () => {
  request.get.mockResolvedValue({ data: { code: 1, response: { total: 276, pending: 275, graded: 1 } } });
  expect(await getJudgeStatsFromServer(7)()).toEqual({ total: 276, pending: 275, graded: 1 });
  expect(request.get).toHaveBeenLastCalledWith('/api/teacher/exam/paper/judgeStats', { params: { userId: 7 } });
});
