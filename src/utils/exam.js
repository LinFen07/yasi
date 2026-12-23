import { request } from "../utils/request.js"
import { validateWritingGrade } from './writing';

const getEssayList = (userId, pageNow = 1, pageSize = 5) => {
  return async () => {
    const response = await request.get('/api/teacher/exam/paper/allIdAndJudge', {
      params: { userId, pageNow, pageSize }
    });
    return response.data;
  };
};

const submitEssayGrade = (id, score, review = '') => {
  return async () => {
    const grade = validateWritingGrade(score, review);
    const response = await request.put('/api/teacher/exam/paper/judgement', null, {
      params: { id, ...grade }
    });
    const result = response.data;
    if (result.code !== 1 || result.response !== true) {
      throw new Error(result.message || '提交失败');
    }
    return result;
  };
};

export { getEssayList, submitEssayGrade };
