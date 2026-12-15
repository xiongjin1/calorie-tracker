import React, { useRef, useState } from 'react';
import {
  BookOpen,
  Calculator,
  Check,
  ChevronDown,
  ChevronUp,
  Download,
  Eye,
  EyeOff,
  KeyRound,
  Scale,
  Sparkles,
  Trash2,
  Upload,
} from 'lucide-react';
import type {
  ActivityLevel,
  AIProvider,
  AISettings,
  CutPace,
  FitnessGoal,
  NutritionTargets,
  ThemeMode,
  UserProfile,
} from '../types';
import { ACTIVITY_CONFIG, CUT_PACE_CONFIG, GOAL_CONFIG } from '../utils/nutrition';
import { PROVIDER_PRESETS, testAIConnection } from '../services/visionApi';
import { GoalIcon } from './Icons';

interface ProfileViewProps {
  profile: UserProfile;
  targets: NutritionTargets;
  aiSettings: AISettings;
  themeMode: ThemeMode;
  onUpdateProfile: (profile: UserProfile) => void;
  onUpdateAISettings: (settings: AISettings) => void;
  onUpdateThemeMode: (mode: ThemeMode) => void;
  onExportBackup: () => void;
  onImportBackup: (file: File) => void;
  onClearTodayLogs: () => void;
}

const GOALS: FitnessGoal[] = ['cut', 'maintain', 'bulk'];
const CUT_PACES: CutPace[] = ['gentle', 'standard', 'aggressive'];
const THEME_OPTIONS: Array<{ value: ThemeMode; label: string }> = [
  { value: 'system', label: '跟随系统' },
  { value: 'light', label: '浅色护眼' },
  { value: 'dark', label: '深色夜间' },
];
const ACTIVITIES: ActivityLevel[] = ['sedentary', 'light', 'moderate', 'active'];
const PROVIDERS: AIProvider[] = [
  'deepseek',
  'gemini',
  'zhipu',
  'qwen',
  'openai-compatible',
];

export const ProfileView: React.FC<ProfileViewProps> = ({
  profile,
  targets,
  aiSettings,
  themeMode,
  onUpdateProfile,
  onUpdateAISettings,
  onUpdateThemeMode,
  onExportBackup,
  onImportBackup,
  onClearTodayLogs,
}) => {
  const fileInputRef = useRef<HTMLInputElement>(null);
  const [showKey, setShowKey] = useState(false);
  const [savedNotice, setSavedNotice] = useState(false);
  const [scienceOpen, setScienceOpen] = useState(true);
  const [testingAI, setTestingAI] = useState(false);
  const [testResult, setTestResult] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);

  const patchProfile = (partial: Partial<UserProfile>) => {
    onUpdateProfile({ ...profile, ...partial });
  };

  const handleProviderChange = (provider: AIProvider) => {
    const preset = PROVIDER_PRESETS[provider];
    setTestResult(null);
    onUpdateAISettings({
      ...aiSettings,
      provider,
      model: preset.defaultModel,
      baseUrl: preset.defaultBaseUrl,
    });
  };

  const handleTestAI = async () => {
    setTestingAI(true);
    setTestResult(null);
    const res = await testAIConnection(aiSettings);
    const sec = (res.latencyMs / 1000).toFixed(1);
    setTestResult({
      ok: res.ok,
      text: res.ok ? `✅ ${res.message}（耗时 ${sec}s）` : `❌ ${res.message}`,
    });
    setTestingAI(false);
  };

  const handleSaveHint = () => {
    setSavedNotice(true);
    setTimeout(() => setSavedNotice(false), 1800);
  };

  const handleClearClick = () => {
    if (!confirmClear) {
      setConfirmClear(true);
      setTimeout(() => setConfirmClear(false), 4000);
      return;
    }
    setConfirmClear(false);
    onClearTodayLogs();
  };

  const goalMeta = GOAL_CONFIG[profile.goal];
  const providerMeta = PROVIDER_PRESETS[aiSettings.provider];

  return (
    <>
      {/* Body metrics & Goal card */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Scale size={17} color="#10B981" />
            身体数据与目标公式
          </h2>
          <span style={{ fontSize: 12, color: 'var(--primary-dark)', fontWeight: 700 }}>
            BMI {targets.bmi} ({targets.bmiCategory})
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 12 }}>
          <div className="field">
            <label>性别</label>
            <div className="segment-group">
              <button
                className={`segment-btn ${profile.gender === 'male' ? 'active' : ''}`}
                onClick={() => patchProfile({ gender: 'male' })}
              >
                👨 男生
              </button>
              <button
                className={`segment-btn ${profile.gender === 'female' ? 'active' : ''}`}
                onClick={() => patchProfile({ gender: 'female' })}
              >
                👩 女生
              </button>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label>身高 (cm)</label>
              <input
                type="number"
                className="input"
                min={100}
                max={240}
                value={profile.heightCm || ''}
                onChange={(e) => patchProfile({ heightCm: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>当前体重 (kg)</label>
              <input
                type="number"
                className="input"
                min={30}
                max={220}
                step="0.5"
                value={profile.weightKg || ''}
                onChange={(e) => patchProfile({ weightKg: Number(e.target.value) })}
              />
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label>年龄 (岁)</label>
              <input
                type="number"
                className="input"
                min={12}
                max={95}
                value={profile.age || ''}
                onChange={(e) => patchProfile({ age: Number(e.target.value) })}
              />
            </div>
            <div className="field">
              <label>日常基础活动量</label>
              <select
                className="select"
                value={profile.activityLevel}
                onChange={(e) =>
                  patchProfile({ activityLevel: e.target.value as ActivityLevel })
                }
              >
                {ACTIVITIES.map((lvl) => (
                  <option key={lvl} value={lvl}>
                    {ACTIVITY_CONFIG[lvl].label} (×{ACTIVITY_CONFIG[lvl].factor})
                  </option>
                ))}
              </select>
            </div>
          </div>

          <div className="field">
            <label>选择你的阶段目标（对应不同热量与蛋白公式）</label>
            <div className="goal-cards">
              {GOALS.map((g) => {
                const meta = GOAL_CONFIG[g];
                const active = profile.goal === g;
                return (
                  <button
                    key={g}
                    className={`goal-card ${active ? 'active' : ''}`}
                    onClick={() => patchProfile({ goal: g })}
                  >
                    <div className="goal-card-emoji" style={{ display: 'flex', justifyContent: 'center' }}>
                      <GoalIcon goal={g} size={18} large />
                    </div>
                    <div className="goal-card-label">{meta.label}</div>
                    <div className="goal-card-sub">蛋白 {meta.proteinPerKg}g/kg</div>
                  </button>
                );
              })}
            </div>
          </div>

          {profile.goal === 'cut' && (
            <div className="field">
              <label>减脂速率（调整每日热量缺口）</label>
              <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
                {CUT_PACES.map((p) => {
                  const active = (profile.cutPace || 'standard') === p;
                  return (
                    <button
                      key={p}
                      className={`segment-btn ${active ? 'active' : ''}`}
                      style={{ fontSize: 12, padding: '8px 6px' }}
                      onClick={() => patchProfile({ cutPace: p })}
                    >
                      {CUT_PACE_CONFIG[p].label}
                    </button>
                  );
                })}
              </div>
              <span style={{ fontSize: 11, color: 'var(--text-secondary)' }}>
                {CUT_PACE_CONFIG[profile.cutPace || 'standard'].desc}
              </span>
            </div>
          )}

          {/* Optional manual override for daily calories & protein */}
          <div
            style={{
              background: 'var(--surface-soft)',
              border: '1px solid var(--border)',
              borderRadius: 12,
              padding: '10px 12px',
              display: 'flex',
              flexDirection: 'column',
              gap: 8,
            }}
          >
            <div style={{ display: 'flex', alignItems: 'center', justifyContent: 'space-between' }}>
              <span style={{ fontSize: 12, fontWeight: 700, color: 'var(--text)' }}>
                手动微调目标（留空则按科学公式自动计算）
              </span>
              {(profile.customCalories || profile.customProtein) && (
                <button
                  style={{
                    border: 'none',
                    background: 'none',
                    color: 'var(--primary-dark)',
                    fontSize: 11,
                    fontWeight: 700,
                    cursor: 'pointer',
                  }}
                  onClick={() =>
                    patchProfile({ customCalories: undefined, customProtein: undefined })
                  }
                >
                  恢复公式计算
                </button>
              )}
            </div>
            <div className="form-grid-2">
              <div className="field">
                <label>自定义热量 (kcal)</label>
                <input
                  type="number"
                  className="input"
                  style={{ background: 'var(--surface)' }}
                  placeholder={`自动: ${targets.calories}`}
                  value={profile.customCalories || ''}
                  onChange={(e) =>
                    patchProfile({
                      customCalories: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                />
              </div>
              <div className="field">
                <label>自定义蛋白 (g)</label>
                <input
                  type="number"
                  className="input"
                  style={{ background: 'var(--surface)' }}
                  placeholder={`自动: ${targets.protein}`}
                  value={profile.customProtein || ''}
                  onChange={(e) =>
                    patchProfile({
                      customProtein: e.target.value ? Number(e.target.value) : undefined,
                    })
                  }
                />
              </div>
            </div>
          </div>
        </div>

        {/* Calculated daily targets */}
        <div className="target-summary-grid">
          <div
            className="target-box"
            style={{ background: 'var(--primary-soft)', borderColor: '#A7F3D0' }}
          >
            <div className="target-box-val" style={{ color: 'var(--primary-dark)' }}>
              {targets.calories}
            </div>
            <div className="target-box-lbl">热量 kcal</div>
          </div>
          <div className="target-box">
            <div className="target-box-val" style={{ color: '#059669' }}>
              {targets.protein}g
            </div>
            <div className="target-box-lbl">每日蛋白</div>
          </div>
          <div className="target-box">
            <div className="target-box-val" style={{ color: '#2563EB' }}>
              {targets.carbs}g
            </div>
            <div className="target-box-lbl">每日碳水</div>
          </div>
          <div className="target-box">
            <div className="target-box-val" style={{ color: '#D97706' }}>
              {targets.fat}g
            </div>
            <div className="target-box-lbl">每日脂肪</div>
          </div>
        </div>

        {/* Transparent formula breakdown */}
        <div className="formula-box">
          <div
            style={{
              fontWeight: 700,
              color: 'var(--text)',
              marginBottom: 4,
              display: 'flex',
              alignItems: 'center',
              gap: 5,
            }}
          >
            <Calculator size={14} color="#059669" />
            <span>当前「{goalMeta.label}」计算公式明细</span>
          </div>
          <div>• {targets.formulaSummary}</div>
          <div>
            • 热量目标：{goalMeta.calorieFormulaText} → <strong>{targets.calories} kcal</strong>
            {targets.minSafeClamped ? '（已触发最低安全代谢保护）' : ''}
          </div>
          <div>
            • 蛋白质：
            {targets.usedAdjustedWeightForProtein
              ? `因 BMI ≥ 28，按调整瘦体重 ${targets.proteinReferenceWeight}kg × `
              : `体重 ${profile.weightKg}kg × `}
            <strong>{targets.proteinPerKg}g/kg</strong> = <strong>{targets.protein}g</strong>
          </div>
          <div>
            • 脂肪占总热量 25%（{targets.fat}g），剩余分配给碳水（{targets.carbs}g）；饮水基准{' '}
            {targets.waterMl}ml
          </div>
        </div>
      </div>

      {/* Scientific Basis & FAQ Card */}
      <div className="card">
        <button
          style={{
            width: '100%',
            border: 'none',
            background: 'transparent',
            padding: 0,
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'space-between',
            cursor: 'pointer',
          }}
          onClick={() => setScienceOpen((o) => !o)}
        >
          <span className="card-title">
            <BookOpen size={17} color="#2563EB" />
            科学依据：为什么减脂期蛋白反而最高？
          </span>
          {scienceOpen ? <ChevronUp size={18} color="#5C6E64" /> : <ChevronDown size={18} color="#5C6E64" />}
        </button>

        {scienceOpen && (
          <div
            style={{
              marginTop: 12,
              fontSize: 12.5,
              lineHeight: 1.7,
              color: 'var(--text-secondary)',
              display: 'flex',
              flexDirection: 'column',
              gap: 9,
            }}
          >
            <div style={{ background: 'var(--surface-soft)', padding: '10px 12px', borderRadius: 12, border: '1px solid var(--border)' }}>
              <strong style={{ color: 'var(--text)' }}>1. 为什么减脂期蛋白质需要比增肌期更高？</strong>
              <div>
                • <strong>抗肌肉分解（核心原因）</strong>：减脂期处于热量缺口，身体会同时分解脂肪和肌肉供能。国际运动营养学会（<strong>ISSN 2017</strong>）与 <strong>Helms et al. (2014)</strong> 研究表明，热量缺口下摄入 <code>1.8–2.2g/kg</code> 高蛋白才能最大限度保住瘦体重。
              </div>
              <div>
                • <strong>增肌期的“碳水省蛋白效应”</strong>：增肌期热量盈余且碳水充足，胰岛素与糖原可抑制肌肉分解；<strong>Morton et al. (2018, BJSM 荟萃分析)</strong> 指出增肌期蛋白在 <code>1.6–1.8g/kg</code> 即接近合成上限。
              </div>
              <div>
                • <strong>饱腹感与食物热效应（TEF）</strong>：蛋白质消化耗能高达 20%–30%（碳水仅 5%–10%），且饱腹感最强，减脂更不容易饿。
              </div>
            </div>

            <div style={{ background: 'var(--surface-soft)', padding: '10px 12px', borderRadius: 12, border: '1px solid var(--border)' }}>
              <strong style={{ color: 'var(--text)' }}>2. 其他公式的循证来源</strong>
              <div>• <strong>基础代谢 BMR</strong>：Mifflin-St Jeor 公式（1990, <em>AJCN</em>），美国营养学会推荐准确度最高的通用公式。</div>
              <div>• <strong>大体重保护机制</strong>：当 BMI ≥ 28（《中国成人超重肥胖标准 WS/T 428-2013》）时，自动改用「调整体重」计算蛋白，避免大体重人群蛋白推荐值虚高。</div>
              <div>• <strong>运动消耗计算</strong>：基于《身体活动汇编》（Ainsworth et al., 2011）国际标准 <code>MET × 体重(kg) × 时长(h)</code>。</div>
            </div>
          </div>
        )}
      </div>

      {/* AI Model Configuration (DeepSeek + Vision models) */}
      <div className="card">
        <div className="card-header">
          <h2 className="card-title">
            <Sparkles size={17} color="#8B5CF6" />
            AI 模型配置（支持 DeepSeek）
          </h2>
          <span
            style={{
              fontSize: 11,
              fontWeight: 700,
              padding: '2px 8px',
              borderRadius: 999,
              background: aiSettings.apiKey.trim()
                ? 'var(--primary-soft)'
                : 'var(--amber-soft)',
              color: aiSettings.apiKey.trim()
                ? 'var(--primary-dark)'
                : 'var(--amber-text)',
            }}
          >
            {aiSettings.apiKey.trim() ? '已开启真实 AI' : '当前演示模式'}
          </span>
        </div>

        <div style={{ display: 'flex', flexDirection: 'column', gap: 11 }}>
          <div className="field">
            <label>选择 AI 服务商</label>
            <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
              {PROVIDERS.map((p) => (
                <button
                  key={p}
                  className={`segment-btn ${aiSettings.provider === p ? 'active' : ''}`}
                  style={{ fontSize: 13, padding: '9px 8px' }}
                  onClick={() => handleProviderChange(p)}
                >
                  {PROVIDER_PRESETS[p].label}
                </button>
              ))}
            </div>
            <span style={{ fontSize: 12, color: 'var(--text-secondary)', marginTop: 2, lineHeight: 1.5 }}>
              {providerMeta.helpText}
            </span>

            {aiSettings.provider === 'deepseek' && (
              <div className="chip-row" style={{ marginTop: 4 }}>
                <button
                  className={`chip ${aiSettings.model === 'deepseek-chat' ? 'active' : ''}`}
                  style={{ fontSize: 11 }}
                  onClick={() =>
                    onUpdateAISettings({
                      ...aiSettings,
                      model: 'deepseek-chat',
                      baseUrl: 'https://api.deepseek.com/v1',
                    })
                  }
                >
                  官方文字版 (deepseek-chat)
                </button>
                <button
                  className={`chip ${aiSettings.model.includes('deepseek-vl2') ? 'active' : ''}`}
                  style={{ fontSize: 11 }}
                  onClick={() =>
                    onUpdateAISettings({
                      ...aiSettings,
                      model: 'deepseek-ai/deepseek-vl2',
                      baseUrl: 'https://api.siliconflow.cn/v1',
                    })
                  }
                >
                  硅基流动识图版 (deepseek-vl2)
                </button>
              </div>
            )}
          </div>

          <div className="field">
            <label>
              <KeyRound size={12} style={{ verticalAlign: '-1px', marginRight: 4 }} />
              API Key（仅保存在你的本机浏览器，不经第三方服务器）
            </label>
            <div style={{ position: 'relative' }}>
              <input
                type={showKey ? 'text' : 'password'}
                className="input"
                style={{ paddingRight: 40 }}
                placeholder={providerMeta.keyPlaceholder}
                value={aiSettings.apiKey}
                onChange={(e) =>
                  onUpdateAISettings({ ...aiSettings, apiKey: e.target.value.trim() })
                }
              />
              <button
                type="button"
                className="icon-btn"
                style={{
                  position: 'absolute',
                  right: 6,
                  top: '50%',
                  transform: 'translateY(-50%)',
                }}
                onClick={() => setShowKey((s) => !s)}
                aria-label="切换密钥可见性"
              >
                {showKey ? <EyeOff size={16} /> : <Eye size={16} />}
              </button>
            </div>
          </div>

          <div className="form-grid-2">
            <div className="field">
              <label>模型名称</label>
              <input
                className="input"
                value={aiSettings.model}
                placeholder={providerMeta.defaultModel}
                onChange={(e) =>
                  onUpdateAISettings({ ...aiSettings, model: e.target.value })
                }
              />
            </div>
            <div className="field">
              <label>API Base URL</label>
              <input
                className="input"
                value={aiSettings.baseUrl}
                placeholder={providerMeta.defaultBaseUrl}
                onChange={(e) =>
                  onUpdateAISettings({ ...aiSettings, baseUrl: e.target.value })
                }
              />
            </div>
          </div>

          <div className="form-grid-2">
            <button
              className="btn btn-secondary"
              disabled={testingAI || !aiSettings.apiKey.trim()}
              onClick={handleTestAI}
            >
              {testingAI ? '测试中...' : '🧪 测试连接'}
            </button>
            <button className="btn btn-soft" onClick={handleSaveHint}>
              <Check size={16} />
              {savedNotice ? '已保存到本地！' : '保存配置'}
            </button>
          </div>

          {testResult && (
            <div
              style={{
                fontSize: 12,
                padding: '8px 10px',
                borderRadius: 10,
                background: testResult.ok ? 'var(--primary-soft)' : 'var(--danger-soft)',
                color: testResult.ok ? '#065F46' : 'var(--danger-text)',
                lineHeight: 1.5,
              }}
            >
              {testResult.text}
            </div>
          )}
        </div>
      </div>

      {/* Appearance / Dark Mode */}
      <div className="card">
        <div className="card-header" style={{ marginBottom: 10 }}>
          <h2 className="card-title">🌙 外观主题与离线缓存</h2>
          <span style={{ fontSize: 11, color: 'var(--primary-dark)', fontWeight: 700 }}>
            已启用离线秒开
          </span>
        </div>
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr 1fr', gap: 6 }}>
          {THEME_OPTIONS.map((opt) => (
            <button
              key={opt.value}
              className={`segment-btn ${themeMode === opt.value ? 'active' : ''}`}
              style={{ fontSize: 12, padding: '9px 6px' }}
              onClick={() => onUpdateThemeMode(opt.value)}
            >
              {opt.label}
            </button>
          ))}
        </div>
      </div>

      {/* Data Backup & Restore */}
      <div className="card">
        <div className="card-header" style={{ marginBottom: 8 }}>
          <h2 className="card-title">💾 数据备份与手机使用</h2>
        </div>
        <p
          style={{
            margin: '0 0 12px',
            fontSize: 12,
            color: 'var(--text-secondary)',
            lineHeight: 1.6,
          }}
        >
          所有饮食、体重、运动和饮水记录均保存在本机浏览器。换手机或清缓存前，可随时导出 JSON 备份文件并一键恢复。
        </p>

        <input
          ref={fileInputRef}
          type="file"
          accept="application/json,.json"
          style={{ display: 'none' }}
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onImportBackup(f);
            e.target.value = '';
          }}
        />

        <div className="form-grid-2" style={{ marginBottom: 10 }}>
          <button className="btn btn-secondary" onClick={onExportBackup}>
            <Download size={15} />
            导出备份
          </button>
          <button
            className="btn btn-secondary"
            onClick={() => fileInputRef.current?.click()}
          >
            <Upload size={15} />
            导入恢复
          </button>
        </div>

        <button
          className="btn btn-danger-soft"
          style={{ width: '100%' }}
          onClick={handleClearClick}
        >
          <Trash2 size={16} />
          {confirmClear ? '再次点击确认清空今日记录（4秒后取消）' : '清空今日饮食记录'}
        </button>
      </div>
    </>
  );
};
