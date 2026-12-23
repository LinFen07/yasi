import { submitEssayGrade } from './exam';
import { request } from './request';

jest.mock('./request', () => ({ request: { put: jest.fn() } }));

beforeEach(() => request.put.mockReset());

test('submits the writing record id, zero score and trimmed review as query parameters', async () => {
  request.put.mockResolvedValue({ data: { code: 1, response: true } });
  await submitEssayGrade(457, 0, '  结构清晰 & 注意换行\n继续努力  ')();
  expect(request.put).toHaveBeenCalledWith('/api/teacher/exam/paper/judgement', null, {
    params: { id: 457, score: 0, review: '结构清晰 & 注意换行\n继续努力' }
  });
});

test.each([undefined, null, '', -1, 10, 6.5, NaN])('rejects invalid score %s without submitting', async score => {
  await expect(submitEssayGrade(457, score, '评语')()).rejects.toThrow();
  expect(request.put).not.toHaveBeenCalled();
});

test.each(['', ' \n\t '])('rejects blank review %j without submitting', async review => {
  await expect(submitEssayGrade(457, 6, review)()).rejects.toThrow();
  expect(request.put).not.toHaveBeenCalled();
});

test.each([{ code: 1, response: false }, { code: 0 }, { code: 200 }, { code: 500, message: '批改失败' }])(
  'does not report a failed judgement as success: %j', async data => {
    request.put.mockResolvedValue({ data });
    await expect(submitEssayGrade(457, 6, '评语')()).rejects.toThrow();
  }
);
