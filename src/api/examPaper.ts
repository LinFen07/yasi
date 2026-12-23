import { request } from "@/utils/request";

export const select = async (id: number) => {
  return request({
    url: "/api/student/exam/paper/select/" + id,
    method: "POST",
  });
};

/** 试卷听力音频流式地址（支持 Range，无需鉴权） */
export const getStreamAudioUrl = (id: number): string => {
  const base =
    process.env.NODE_ENV === "production"
      ? "http://111.230.5.159:8668"
      : "http://111.230.5.159:8668";
  return `${base}/api/student/exam/paper/streamAudio/${id}`;
};

/**
 * 考前说明音频直链（阿里云 OSS）
 * listen / read / writte 三段说明音频统一走 OSS，
 * 避免考试开始瞬间所有考生并发回源压垮服务器出口。
 */
const INSTRUCTION_AUDIO_DIRECT_URL: Record<string, string> = {
  listen: "https://yasi-api-exam.oss-cn-guangzhou.aliyuncs.com/audio/listen.mp3",
  read: "https://yasi-api-exam.oss-cn-guangzhou.aliyuncs.com/audio/read.mp3",
  writte: "https://yasi-api-exam.oss-cn-guangzhou.aliyuncs.com/audio/writing.mp3",
};

export const getExamInstructionMediaUrl = (type: string): string => {
  return INSTRUCTION_AUDIO_DIRECT_URL[type] || "";
};

// 汇总学生全部授权试卷；后端默认每页仅 5 条，不能只读取第一页。
export const getExam = async (id: number) => {
  const items: any[] = [];
  const seenPages = new Set<string>();
  for (let pageNow = 1; ; pageNow += 1) {
    const result = await request({
      url: '/api/student/examassignment/page',
      method: 'GET',
      params: { userId: id, pageNow, pageSize: 100 },
    });
    if (Number(result?.code) !== 1) {
      throw new Error(result?.message || '加载试卷列表失败');
    }
    const page = result.response;
    const counts = Number(page?.counts);
    if (!Array.isArray(page?.items) || page.counts == null || page.counts === '' || !Number.isInteger(counts) || counts < 0) {
      throw new Error('试卷列表响应异常，请重试');
    }
    if (!page.items.length && items.length < counts) {
      throw new Error('试卷列表未完整返回，请重试');
    }
    const signature = JSON.stringify(page.items.map((item: any) => item.id ?? item.examPaperId));
    if ((page.pageNo != null && Number(page.pageNo) !== pageNow) || seenPages.has(signature)) {
      throw new Error('试卷列表分页异常，请重试');
    }
    seenPages.add(signature);
    items.push(...page.items);
    if (items.length >= counts) {
      return { ...result, response: { ...page, items } };
    }
  }
};

export const getAdminExam = async () => {
  return request({
    url: "/api/admin/exam/paper/allIdAndName",
    method: "POST",
  });
};
