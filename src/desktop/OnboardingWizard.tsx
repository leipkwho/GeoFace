import React, { useMemo, useState } from 'react';
import { ArrowRight, BookOpen, CheckCircle2, Circle, Compass, X } from 'lucide-react';

export interface WizardStep {
  id: string;
  title: string;
  desc: string;
  targetPage: string;
  ctaLabel: string;
  autoDone: boolean;
}

interface OnboardingWizardProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (page: string) => void;
  onOpenManual: () => void;
  completionFlags: {
    hasAccount: boolean;
    hasByokKey: boolean;
    hasFacts: boolean;
    hasQuestions: boolean;
    hasSamples: boolean;
    hasOverride: boolean;
  };
  manualChecked: string[];
  onToggleManualCheck: (stepId: string) => void;
}

export const OnboardingWizard: React.FC<OnboardingWizardProps> = ({
  open,
  onClose,
  onNavigate,
  onOpenManual,
  completionFlags,
  manualChecked,
  onToggleManualCheck,
}) => {
  const [selectedStepId, setSelectedStepId] = useState<string>('step_1');

  const steps: WizardStep[] = useMemo(
    () => [
      {
        id: 'step_1',
        title: '登录账号与了解工作台',
        desc: '确认当前登录状态、授权有效期与平台余额只读缓存。断网时可切换右上角「离线只读」继续浏览本地 GEO 数据。',
        targetPage: 'workspace',
        ctaLabel: '前往工作台',
        autoDone: completionFlags.hasAccount,
      },
      {
        id: 'step_2',
        title: '配置本人引擎 Key（BYOK）',
        desc: '录入 DeepSeek / 通义千问等个人 API Key 与单价参数。Key 仅保存于本机客户端，永不上传云端，采样费用不扣平台余额。',
        targetPage: 'settings',
        ctaLabel: '配置引擎 Key',
        autoDone: completionFlags.hasByokKey,
      },
      {
        id: 'step_3',
        title: '确认项目与品牌事实库',
        desc: '检查目标品牌、别名、排除词与自有域名，并将产品参数、报价和官方信源录入事实库，作为资产生成的唯一来源。',
        targetPage: 'projects',
        ctaLabel: '查看项目与事实库',
        autoDone: completionFlags.hasFacts,
      },
      {
        id: 'step_4',
        title: '维护题库与审核扩词',
        desc: '导入或新建用户常问的问题，并对公开搜索下拉扩词候选进行人工勾选审核入库。',
        targetPage: 'questions',
        ctaLabel: '管理题库与扩词',
        autoDone: completionFlags.hasQuestions,
      },
      {
        id: 'step_5',
        title: '发起首轮采样或导入网页样本',
        desc: '在采样中心预览请求数与 BYOK 预估费用后启动 API 采样；或粘贴网页版回答至独立「网页账本」（二者严格分账）。',
        targetPage: 'sampling',
        ctaLabel: '前往采样中心',
        autoDone: completionFlags.hasSamples,
      },
      {
        id: 'step_6',
        title: '人工纠偏、诊断与导出报告',
        desc: '复核样本是否提及、顺位与疑似负面，保存后指标即时重算；随后查看四层诊断、生成优化工单并导出脱敏报告。',
        targetPage: 'samples',
        ctaLabel: '前往样本纠偏',
        autoDone: completionFlags.hasOverride,
      },
    ],
    [completionFlags]
  );

  if (!open) return null;

  const isDone = (s: WizardStep) => s.autoDone || manualChecked.includes(s.id);
  const doneCount = steps.filter(isDone).length;
  const activeStep = steps.find((s) => s.id === selectedStepId) || steps[0];
  const activeIdx = steps.findIndex((s) => s.id === activeStep.id);

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/35 backdrop-blur-[1px] flex items-center justify-center p-4">
      <div
        role="dialog"
        aria-modal="true"
        aria-label="GeoFace 新手上手向导"
        className="w-full max-w-[780px] bg-white border border-slate-200 rounded-xl shadow-xl overflow-hidden flex flex-col max-h-[88vh] animate-panel-in"
      >
        {/* Header */}
        <div className="px-6 py-4 border-b border-slate-200 flex items-center justify-between gap-4">
          <div className="flex items-center gap-2.5">
            <Compass className="w-5 h-5 text-blue-700 shrink-0" />
            <div>
              <h2 className="text-base font-bold text-slate-900">新手上手向导</h2>
              <p className="text-xs text-slate-500 tabular-nums">
                完成 6 个核心步骤即可跑通完整 GEO 优化闭环 · 当前进度 {doneCount} / {steps.length}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="w-8 h-8 rounded-lg hover:bg-slate-100 flex items-center justify-center text-slate-500 hover:text-slate-900"
            aria-label="关闭向导"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Progress line */}
        <div className="h-1 bg-slate-100 w-full">
          <div
            className="h-full bg-blue-700 transition-all duration-300"
            style={{ width: `${Math.round((doneCount / steps.length) * 100)}%` }}
          />
        </div>

        {/* Body split */}
        <div className="grid grid-cols-1 md:grid-cols-12 flex-1 min-h-0 overflow-y-auto">
          {/* Step rail */}
          <div className="md:col-span-5 border-b md:border-b-0 md:border-r border-slate-200 bg-[#F8FAFC] p-3 space-y-1">
            {steps.map((step, i) => {
              const completed = isDone(step);
              const selected = step.id === activeStep.id;
              return (
                <button
                  key={step.id}
                  type="button"
                  onClick={() => setSelectedStepId(step.id)}
                  className={`w-full text-left px-3 py-2.5 rounded-lg flex items-start gap-2.5 transition-colors ${
                    selected ? 'bg-white border border-blue-200 shadow-xs' : 'border border-transparent hover:bg-slate-100'
                  }`}
                >
                  {completed ? (
                    <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0 mt-0.5" />
                  ) : (
                    <Circle className="w-4 h-4 text-slate-300 shrink-0 mt-0.5" />
                  )}
                  <div className="min-w-0">
                    <div className={`text-xs font-medium truncate ${selected ? 'text-blue-900' : 'text-slate-800'}`}>
                      {i + 1}. {step.title}
                    </div>
                    <div className="text-[11px] text-slate-400 mt-0.5">
                      {step.autoDone ? '已自动检测完成' : completed ? '已手动标记完成' : '待操作'}
                    </div>
                  </div>
                </button>
              );
            })}
          </div>

          {/* Step detail */}
          <div className="md:col-span-7 p-6 flex flex-col justify-between gap-6">
            <div className="space-y-4">
              <div className="text-xs text-slate-400 font-mono tabular-nums">
                步骤 0{activeIdx + 1} / 0{steps.length}
              </div>
              <h3 className="text-lg font-bold text-slate-900">{activeStep.title}</h3>
              <p className="text-sm text-slate-600 leading-relaxed">{activeStep.desc}</p>

              <div className="pt-2 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => {
                    onNavigate(activeStep.targetPage);
                    onClose();
                  }}
                  className="h-9 px-4 bg-blue-700 hover:bg-blue-800 text-white text-xs font-medium rounded-lg flex items-center gap-1.5"
                >
                  {activeStep.ctaLabel}
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>

                {!activeStep.autoDone && (
                  <button
                    type="button"
                    onClick={() => onToggleManualCheck(activeStep.id)}
                    className="h-9 px-3.5 border border-slate-300 hover:bg-slate-50 text-slate-700 text-xs font-medium rounded-lg"
                  >
                    {manualChecked.includes(activeStep.id) ? '取消完成标记' : '标记此步已完成'}
                  </button>
                )}
              </div>

              <div className="p-3.5 rounded-lg bg-slate-50 border border-slate-200 text-xs text-slate-600 leading-relaxed">
                提示：平台后台商户号、Goodimg Token 及协议价等参数可随时在独立管理后台统一填入，不阻塞当前客户端体验。
              </div>
            </div>

            {/* Footer actions */}
            <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-3">
              <button
                type="button"
                onClick={() => {
                  onOpenManual();
                  onClose();
                }}
                className="text-xs font-medium text-blue-700 hover:underline flex items-center gap-1.5"
              >
                <BookOpen className="w-3.5 h-3.5" />
                查看完整使用手册
              </button>

              <div className="flex items-center gap-2">
                <button
                  type="button"
                  disabled={activeIdx === 0}
                  onClick={() => setSelectedStepId(steps[activeIdx - 1].id)}
                  className="h-8 px-3 border border-slate-300 rounded-lg text-xs text-slate-700 hover:bg-slate-50 disabled:opacity-40"
                >
                  上一步
                </button>
                {activeIdx < steps.length - 1 ? (
                  <button
                    type="button"
                    onClick={() => setSelectedStepId(steps[activeIdx + 1].id)}
                    className="h-8 px-3.5 bg-slate-900 text-white rounded-lg text-xs font-medium hover:bg-slate-800"
                  >
                    下一步
                  </button>
                ) : (
                  <button
                    type="button"
                    onClick={onClose}
                    className="h-8 px-3.5 bg-emerald-700 text-white rounded-lg text-xs font-medium hover:bg-emerald-800"
                  >
                    完成引导
                  </button>
                )}
              </div>
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};
