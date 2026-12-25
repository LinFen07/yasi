// These fallbacks only apply to the documented question IDs.
const WRITING_QUESTIONS = {
  359: { taskName: 'Task 1', title: 'The chart below shows the total number of minutes (in billions) of telephone calls in the UK, divided into three categories, from 1995–2002.' },
  577: { taskName: 'Task 2', title: 'Governments should spend money on railways rather than roads. To what extent do you agree or disagree with this statement?' }
};

export const getWritingQuestion = (questionId) => WRITING_QUESTIONS[questionId] || {
  taskName: `题目 ${questionId ?? '未知'}`, title: '暂无题目要求'
};

export const getWritingPart = (essay, index) => {
  if (essay.partNo === 1 || essay.partNo === 2) return essay.partNo;
  const match = getWritingQuestion(essay.questionId).taskName.match(/^Task ([12])$/);
  return match ? Number(match[1]) : index + 1;
};

export const isWritingGraded = (score, review) =>
  score !== null && score !== undefined && typeof review === 'string' && review.trim() !== '';

export const validateWritingGrade = (score, review) => {
  if (score === null || score === undefined || score === '' || !Number.isInteger(Number(score)) || Number(score) < 0 || Number(score) > 9) {
    throw new Error('评分必须为 0–9 的整数');
  }
  if (typeof review !== 'string' || !review.trim()) {
    throw new Error('评语不能为空，否则不算已评阅');
  }
  if (Array.from(review.trim()).length > 500) {
    throw new Error('评语不能超过 500 个字符');
  }
  return { score: Number(score), review: review.trim() };
};
