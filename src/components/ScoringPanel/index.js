import React from 'react';
import PropTypes from 'prop-types';
import { Form, Card, InputNumber } from 'antd';
import { getWritingQuestion } from '../../utils/writing';
import './index.scss';

const renderQuestionTitle = (html) => {
    const doc = new DOMParser().parseFromString(html, 'text/html');
    const render = (node, key) => {
        if (node.nodeType === 3) return node.textContent;
        if (node.nodeType !== 1) return null;
        const tag = node.tagName.toLowerCase();
        if (['script', 'style', 'iframe', 'object', 'embed'].includes(tag)) return null;
        if (tag === 'img') {
            const src = node.getAttribute('src') || '';
            if (!/^(https?:\/\/|\/(?!\/))/i.test(src)) return null;
            return <img key={key} src={src} alt={node.getAttribute('alt') || '题目图片'} style={{ maxWidth: '100%' }} />;
        }
        if (tag === 'br') return <br key={key} />;
        const children = Array.from(node.childNodes).map((child, index) => render(child, index));
        return ['p', 'div', 'li'].includes(tag) ? <div key={key}>{children}</div> : <span key={key}>{children}</span>;
    };
    return Array.from(doc.body.childNodes).map((node, index) => render(node, index));
};

const ScoringPanel = ({ paperData = {}, fieldName = 'score' }) => {
    const question = getWritingQuestion(paperData.questionId);
    const title = paperData.questionTitle ? renderQuestionTitle(paperData.questionTitle) : question.title;
    const studentAnswer = paperData.composition?.[0]?.studentAnswer || '';

    return (
        <div className="scoring-panel">
            <Card className="scoring-panel__essay" title={paperData.partNo ? `Task ${paperData.partNo}` : question.taskName}>
                <div className="scoring-panel__section">
                    <h3 className="scoring-panel__label">题目要求</h3>
                    <div className="scoring-panel__title-box">{title}</div>
                </div>
                <div className="scoring-panel__section">
                    <h3 className="scoring-panel__label">作文内容</h3>
                    <div className="scoring-panel__content" style={{ whiteSpace: 'pre-wrap' }}>
                        {studentAnswer || '暂无作答'}
                    </div>
                </div>
            </Card>
            <Card className="scoring-panel__score" title="考生信息与评分">
                <div className="scoring-panel__meta">
                    <div><strong>姓名：</strong>{paperData.studentName || '未知'}</div>
                    <div><strong>学号：</strong>{paperData.userName || '-'}</div>
                    <div><strong>试卷：</strong>{paperData.paperName || '-'}</div>
                    <div><strong>原评分：</strong>{paperData.score ?? '未评分'}</div>
                </div>
                <Form.Item
                    name={fieldName}
                    label="评分（0–9）"
                    rules={[
                        { required: true, message: '请输入评分' },
                        { type: 'integer', min: 0, max: 9, message: '评分必须为 0–9 的整数' }
                    ]}
                >
                    <InputNumber min={0} max={9} step={1} style={{ width: '100%' }} />
                </Form.Item>
            </Card>
        </div>
    );
};

ScoringPanel.propTypes = { paperData: PropTypes.object };
export default ScoringPanel;
