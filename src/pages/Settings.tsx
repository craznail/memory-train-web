import { useEffect, useMemo, useRef, useState, type ChangeEvent } from 'react';
import { Layout } from '../components/Layout';
import { PWAInstallButton } from '../components/PWAInstallButton';
import {
  DAILY_LIMIT,
  PROVIDER_DEFAULTS,
  clearImageGenPrefs,
  getDailyCount,
  isConfigured,
  loadImageGenPrefs,
  resolveImageGenPrefs,
  saveImageGenPrefs,
  type ImageProvider,
  type ResolvedImageGenPrefs,
} from '../lib/imageGen';
import {
  MAX_RECOMMENDED_IMAGE_BYTES,
  backupFilename,
  clearTrainingData,
  exportTrainingBackupWithImages,
  formatBytesCompact,
  importTrainingBackupWithImages,
  parseBackupJson,
  summarizeTrainingData,
  type TrainingBackup,
  type TrainingSummary,
} from '../lib/backup';
import {
  PLAYBACK_RATES,
  PLAYBACK_RATE_LABEL,
  loadPlaybackRate,
  savePlaybackRate,
  type PlaybackRate,
} from '../lib/playbackPrefs';
import {
  AUDIENCE_PACKS,
  loadAudiencePack,
  saveAudiencePack,
  type AudiencePack,
} from '../lib/audiencePrefs';
import {
  clearSceneImageCache,
  getSceneImageCacheStats,
  type SceneImageCacheStats,
} from '../lib/sceneImageCache';
import {
  loadPracticeInterferenceTimerEnabled,
  savePracticeInterferenceTimerEnabled,
} from '../lib/interferencePrefs';
import { loadActiveRecallEnabled, saveActiveRecallEnabled } from '../lib/recallPrefs';
import {
  applyFontScale,
  loadFontScale,
  saveFontScale,
  type FontScale,
} from '../lib/fontScalePrefs';

function EyeOpenIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M2 12s3.5-7 10-7 10 7 10 7-3.5 7-10 7S2 12 2 12z"
        stroke="#9CA3AF"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
      <circle cx="12" cy="12" r="3" stroke="#9CA3AF" strokeWidth="1.75" />
    </svg>
  );
}

function EyeClosedIcon() {
  return (
    <svg width="18" height="18" viewBox="0 0 24 24" fill="none" aria-hidden>
      <path
        d="M3 3l18 18M10.6 10.7a3 3 0 004.2 4.2M9.5 5.5C10.3 5.2 11.1 5 12 5c6.5 0 10 7 10 7a17.6 17.6 0 01-4.2 4.6M6.1 6.1A17.3 17.3 0 002 12s3.5 7 10 7c1.3 0 2.5-.3 3.6-.7"
        stroke="#9CA3AF"
        strokeWidth="1.75"
        strokeLinecap="round"
        strokeLinejoin="round"
      />
    </svg>
  );
}

interface PendingImport {
  fileName: string;
  backup: TrainingBackup;
  summary: TrainingSummary;
  keyCount: number;
  imageCount: number;
  sourceVersion: 1 | 2;
}

export function Settings() {
  const initial = useMemo(() => loadImageGenPrefs(), []);
  const [provider, setProvider] = useState<ImageProvider>(initial.provider);
  const [baseUrl, setBaseUrl] = useState(initial.baseUrl);
  const [model, setModel] = useState(initial.model);
  const [apiKey, setApiKey] = useState(initial.apiKey);
  const [showKey, setShowKey] = useState(false);
  const [savedPrefs, setSavedPrefs] = useState<ResolvedImageGenPrefs>(initial);
  const defaults = PROVIDER_DEFAULTS[provider];

  const onProviderChange = (next: ImageProvider) => {
    if (next === provider) return;
    setProvider(next);
    // Switching provider brings in that provider's official endpoint and default model.
    setBaseUrl(PROVIDER_DEFAULTS[next].baseUrl);
    setModel(PROVIDER_DEFAULTS[next].model);
  };
  const [dailyCount, setDailyCount] = useState(() => getDailyCount());
  const [savedFlash, setSavedFlash] = useState(false);

  // Playback rate, audience pack, interference countdown, active recall & font scale preferences
  const [playbackRate, setPlaybackRate] = useState<PlaybackRate>(() => loadPlaybackRate());
  const [audiencePack, setAudiencePack] = useState<AudiencePack>(() => loadAudiencePack());
  const [practiceIntfTimer, setPracticeIntfTimer] = useState<boolean>(() =>
    loadPracticeInterferenceTimerEnabled(),
  );
  const [activeRecall, setActiveRecall] = useState<boolean>(() => loadActiveRecallEnabled());
  const [fontScale, setFontScale] = useState<FontScale>(() => loadFontScale());

  // Training data backup & reset state
  const [summary, setSummary] = useState<TrainingSummary>(() => summarizeTrainingData());
  const [imageStats, setImageStats] = useState<SceneImageCacheStats>({ count: 0, totalBytes: 0 });
  const [backupBusy, setBackupBusy] = useState(false);
  const [backupMsg, setBackupMsg] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);
  const [pendingImport, setPendingImport] = useState<PendingImport | null>(null);
  const [confirmClear, setConfirmClear] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    let alive = true;
    getSceneImageCacheStats().then((stats) => {
      if (alive) setImageStats(stats);
    });
    return () => {
      alive = false;
    };
  }, []);

  const refreshImageStats = async () => {
    const stats = await getSceneImageCacheStats();
    setImageStats(stats);
  };

  const onPlaybackRateChange = (rate: PlaybackRate) => {
    setPlaybackRate(rate);
    savePlaybackRate(rate);
  };

  const onAudiencePackChange = (pack: AudiencePack) => {
    setAudiencePack(pack);
    saveAudiencePack(pack);
  };

  const onTogglePracticeIntfTimer = () => {
    const next = !practiceIntfTimer;
    setPracticeIntfTimer(next);
    savePracticeInterferenceTimerEnabled(next);
  };

  const onToggleActiveRecall = () => {
    const next = !activeRecall;
    setActiveRecall(next);
    saveActiveRecallEnabled(next);
  };

  const onFontScaleChange = (next: FontScale) => {
    setFontScale(next);
    saveFontScale(next);
    applyFontScale(next);
  };

  const configured = isConfigured(savedPrefs);

  const onSave = () => {
    const next = resolveImageGenPrefs({ provider, baseUrl, model, apiKey: apiKey.trim() });
    saveImageGenPrefs(next);
    setSavedPrefs(next);
    setBaseUrl(next.baseUrl);
    setModel(next.model);
    setApiKey(next.apiKey);
    setDailyCount(getDailyCount());
    setSavedFlash(true);
    window.setTimeout(() => setSavedFlash(false), 1200);
  };

  const onClear = () => {
    clearImageGenPrefs();
    const empty = resolveImageGenPrefs(null);
    setSavedPrefs(empty);
    setProvider(empty.provider);
    setBaseUrl(empty.baseUrl);
    setModel(empty.model);
    setApiKey('');
    setShowKey(false);
    setDailyCount(getDailyCount());
  };

  const onExportBackup = async (includeImages = true) => {
    setConfirmClear(false);
    setPendingImport(null);
    setBackupBusy(true);
    try {
      const now = new Date();
      const { backup, imageCount } = await exportTrainingBackupWithImages(undefined, now, {
        includeImages,
      });
      const json = JSON.stringify(backup, null, 2);
      const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = backupFilename(now);
      document.body.appendChild(a);
      a.click();
      a.remove();
      window.setTimeout(() => URL.revokeObjectURL(url), 1000);
      const imgSuffix =
        imageCount > 0 ? `，含 ${imageCount} 张宫殿本地图` : includeImages ? '' : '（仅记录，不含图）';
      setBackupMsg({
        kind: 'ok',
        text: `已导出 ${backupFilename(now)}${imgSuffix}（不含 API Key）`,
      });
    } catch {
      setBackupMsg({ kind: 'error', text: '导出备份失败，请重试' });
    } finally {
      setBackupBusy(false);
    }
  };

  const onSelectImportFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setConfirmClear(false);
    try {
      const text = await file.text();
      const res = parseBackupJson(text);
      if (!res.ok) {
        setPendingImport(null);
        setBackupMsg({ kind: 'error', text: res.error });
        return;
      }
      setBackupMsg(null);
      setPendingImport({
        fileName: file.name,
        backup: res.backup,
        summary: res.summary,
        keyCount: res.keyCount,
        imageCount: res.imageCount,
        sourceVersion: res.sourceVersion,
      });
    } catch {
      setPendingImport(null);
      setBackupMsg({ kind: 'error', text: '读取备份文件失败，请重试' });
    }
  };

  const onConfirmImport = async () => {
    if (!pendingImport) return;
    setBackupBusy(true);
    try {
      const { imageCount } = await importTrainingBackupWithImages(pendingImport.backup);
      setPlaybackRate(loadPlaybackRate());
      setAudiencePack(loadAudiencePack());
      setPracticeIntfTimer(loadPracticeInterferenceTimerEnabled());
      setActiveRecall(loadActiveRecallEnabled());
      const restoredScale = loadFontScale();
      setFontScale(restoredScale);
      applyFontScale(restoredScale);
      setSummary(summarizeTrainingData());
      await refreshImageStats();
      setPendingImport(null);
      const imgText = imageCount > 0 ? `及 ${imageCount} 张宫殿本地图` : '';
      setBackupMsg({
        kind: 'ok',
        text: `训练数据${imgText}已恢复，返回首页即可查看最新记录`,
      });
    } catch {
      setBackupMsg({ kind: 'error', text: '恢复备份失败，请重试' });
    } finally {
      setBackupBusy(false);
    }
  };

  const onConfirmClearTraining = async () => {
    clearTrainingData();
    await clearSceneImageCache();
    setPlaybackRate(loadPlaybackRate());
    setAudiencePack(loadAudiencePack());
    setPracticeIntfTimer(loadPracticeInterferenceTimerEnabled());
    setActiveRecall(loadActiveRecallEnabled());
    const resetScale = loadFontScale();
    setFontScale(resetScale);
    applyFontScale(resetScale);
    setSummary(summarizeTrainingData());
    await refreshImageStats();
    setConfirmClear(false);
    setPendingImport(null);
    setBackupMsg({ kind: 'ok', text: '已清空本机训练数据（生图 API Key 配置已保留）' });
  };

  return (
    <Layout title="设置">
      <section className="card stack" aria-label="适用人群与题库" data-testid="settings-audience">
        <div>
          <div style={{ fontWeight: 700 }}>适用人群与题库</div>
          <p className="muted" style={{ marginTop: 4 }}>
            切换后将同步作用于今日训练、练听力、测听力与随机变式题（原有错题本不受影响）
          </p>
        </div>
        <div className="audience-grid" role="radiogroup" aria-label="选择适用人群题库">
          {AUDIENCE_PACKS.map((pack) => {
            const active = audiencePack === pack.id;
            return (
              <button
                key={pack.id}
                type="button"
                role="radio"
                aria-checked={active}
                className={active ? 'audience-opt is-active press' : 'audience-opt press'}
                onClick={() => onAudiencePackChange(pack.id)}
                data-testid={`audience-opt-${pack.id}`}
              >
                <span className="audience-opt-top">
                  <strong>{pack.label}</strong>
                  <span className="audience-opt-age">{pack.ageHint}</span>
                </span>
                <span className="audience-opt-desc">{pack.description}</span>
                <span className="audience-opt-sample">示例：{pack.sampleTopics}</span>
              </button>
            );
          })}
        </div>
      </section>

      <section className="card stack" aria-label="朗读语速" data-testid="settings-playback">
        <div>
          <div style={{ fontWeight: 700 }}>朗读语速</div>
          <p className="muted" style={{ marginTop: 4 }}>
            用于练听力、今日训练与错题复听；正式测听力固定标准 1.0x 以保证分数可比
          </p>
        </div>
        <div className="level-switch" role="radiogroup" aria-label="默认朗读语速">
          {PLAYBACK_RATES.map((rate) => (
            <button
              key={rate}
              type="button"
              role="radio"
              aria-checked={playbackRate === rate}
              className={playbackRate === rate ? 'level-seg is-active' : 'level-seg'}
              onClick={() => onPlaybackRateChange(rate)}
            >
              {PLAYBACK_RATE_LABEL[rate]}
            </button>
          ))}
        </div>

        <div className="settings-toggle-row" data-testid="settings-interference-timer">
          <div className="settings-toggle-copy">
            <strong>练习抗干扰倒计时</strong>
            <span className="muted">
              开启后在练听力与今日训练的抗干扰环节限时 10 秒（儿童模式 15 秒）；正式测听力始终开启
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={practiceIntfTimer}
            aria-label="练习抗干扰倒计时"
            data-testid="interference-timer-toggle"
            className={`settings-toggle-btn press${practiceIntfTimer ? ' is-on' : ''}`}
            onClick={onTogglePracticeIntfTimer}
          >
            {practiceIntfTimer ? '已开启' : '已关闭'}
          </button>
        </div>
        <div className="settings-toggle-row" data-testid="settings-active-recall">
          <div className="settings-toggle-copy">
            <strong>主动回忆模式（进阶）</strong>
            <span className="muted">
              开启后在练听力、今日训练与错题复听中先隐藏四个选项，凭记忆主动提取后再核对
            </span>
          </div>
          <button
            type="button"
            role="switch"
            aria-checked={activeRecall}
            aria-label="主动回忆模式"
            data-testid="active-recall-toggle"
            className={`settings-toggle-btn press${activeRecall ? ' is-on' : ''}`}
            onClick={onToggleActiveRecall}
          >
            {activeRecall ? '已开启' : '已关闭'}
          </button>
        </div>
      </section>

      <section className="card stack" aria-label="显示与无障碍" data-testid="settings-accessibility">
        <div>
          <div style={{ fontWeight: 700 }}>显示与无障碍</div>
          <p className="muted" style={{ marginTop: 4 }}>
            支持大字护眼阅读与双指缩放；电脑端作答支持键盘 1–4 选选项、Enter 确认、Space 播放
          </p>
        </div>
        <div className="level-switch" role="radiogroup" aria-label="字体大小">
          <button
            type="button"
            role="radio"
            aria-checked={fontScale === 'standard'}
            className={fontScale === 'standard' ? 'level-seg is-active' : 'level-seg'}
            onClick={() => onFontScaleChange('standard')}
            data-testid="font-scale-standard"
          >
            标准字号
          </button>
          <button
            type="button"
            role="radio"
            aria-checked={fontScale === 'large'}
            className={fontScale === 'large' ? 'level-seg is-active' : 'level-seg'}
            onClick={() => onFontScaleChange('large')}
            data-testid="font-scale-large"
          >
            大字（护眼）
          </button>
        </div>
      </section>

      <PWAInstallButton variant="section" />

      <section className="card stack" style={{ position: 'relative' }} aria-label="生图服务配置">
        <div
          style={{
            position: 'absolute',
            top: 16,
            right: 16,
            fontSize: 12,
            fontWeight: 700,
            padding: '4px 10px',
            borderRadius: 999,
            background: configured ? 'var(--color-success-soft)' : 'var(--color-surface-muted)',
            color: configured ? 'var(--color-success)' : 'var(--color-text-secondary)',
          }}
        >
          {configured ? '已配置' : '未配置'}
        </div>

        <div style={{ paddingRight: 72 }}>
          <div style={{ fontWeight: 700 }}>生图服务（可选）</div>
          <p className="muted" style={{ marginTop: 4 }}>
            不填也能用，会显示示意图
          </p>
        </div>

        <label className="stack" style={{ gap: 6 }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>服务商</span>
          <select
            className="input-field"
            aria-label="服务商"
            value={provider}
            onChange={(e) => onProviderChange(e.target.value as ImageProvider)}
          >
            {(Object.keys(PROVIDER_DEFAULTS) as ImageProvider[]).map((id) => (
              <option key={id} value={id}>
                {PROVIDER_DEFAULTS[id].label}
              </option>
            ))}
          </select>
        </label>

        <label className="stack" style={{ gap: 6 }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>模型</span>
          <input
            className="input-field"
            type="text"
            aria-label="模型"
            autoComplete="off"
            spellCheck={false}
            value={model}
            onChange={(e) => setModel(e.target.value)}
            placeholder={defaults.model}
          />
        </label>

        <label className="stack" style={{ gap: 6 }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>接口地址</span>
          <input
            className="input-field"
            type="url"
            autoComplete="off"
            spellCheck={false}
            value={baseUrl}
            onChange={(e) => setBaseUrl(e.target.value)}
            aria-label="接口地址"
            placeholder={defaults.baseUrl}
          />
        </label>

        <label className="stack" style={{ gap: 6 }}>
          <span style={{ fontWeight: 600, fontSize: 14 }}>API Key</span>
          <div style={{ position: 'relative' }}>
            <input
              className="input-field"
              type={showKey ? 'text' : 'password'}
              autoComplete="off"
              spellCheck={false}
              value={apiKey}
              onChange={(e) => setApiKey(e.target.value)}
              placeholder="sk-…"
              style={{ paddingRight: 44 }}
            />
            <button
              type="button"
              aria-label={showKey ? '隐藏 Key' : '显示 Key'}
              onClick={() => setShowKey((v) => !v)}
              style={{
                position: 'absolute',
                right: 8,
                top: '50%',
                transform: 'translateY(-50%)',
                width: 32,
                height: 32,
                display: 'grid',
                placeItems: 'center',
                borderRadius: 8,
                padding: 0,
              }}
            >
              {showKey ? <EyeClosedIcon /> : <EyeOpenIcon />}
            </button>
          </div>
        </label>

        <button type="button" className="btn-primary" onClick={onSave}>
          {savedFlash ? '已保存' : '保存'}
        </button>
        <button
          type="button"
          onClick={onClear}
          style={{
            background: 'none',
            border: 'none',
            color: 'var(--color-text-secondary)',
            fontWeight: 600,
            fontSize: 14,
            padding: '4px 0',
            cursor: 'pointer',
          }}
        >
          清除
        </button>

        <div className="stack" style={{ gap: 4, marginTop: 4 }}>
          <p className="muted" style={{ margin: 0 }}>
            Key 只存在本机浏览器，只在生成画面时发给你填的接口
          </p>
          <p className="muted" style={{ margin: 0 }}>
            今日已生成 {dailyCount} / {DAILY_LIMIT}
          </p>
        </div>
      </section>

      <section className="card stack" aria-label="训练数据备份" data-testid="settings-backup">
        <div>
          <div style={{ fontWeight: 700 }}>训练数据备份</div>
          <p className="muted" style={{ marginTop: 4 }}>
            测验记录、打卡、错题本与宫殿画面都存在本机；导出文件不包含 API Key
          </p>
        </div>

        <div className="backup-stats" aria-label="本机数据概览">
          <div className="backup-stat">
            <strong>{summary.testCount}</strong>
            <span>测验记录</span>
          </div>
          <div className="backup-stat">
            <strong>{summary.checkedDays}</strong>
            <span>打卡天数</span>
          </div>
          <div className="backup-stat">
            <strong>{summary.wrongCount}</strong>
            <span>错题本</span>
          </div>
          <div className="backup-stat">
            <strong>{summary.sceneCount}</strong>
            <span>宫殿画面</span>
          </div>
        </div>

        <div className="backup-image-note" data-testid="backup-image-note">
          {imageStats.count > 0
            ? `已缓存 ${imageStats.count} 张宫殿本地图（约 ${formatBytesCompact(imageStats.totalBytes)}），导出备份时将无损打包，换机导入可直接恢复`
            : 'V2 备份协议已启用：如有宫殿本地图将自动随备份文件一起打包，兼容旧版 V1 备份导入'}
        </div>

        {imageStats.totalBytes > MAX_RECOMMENDED_IMAGE_BYTES && (
          <div className="backup-warn" role="note" data-testid="backup-size-warning">
            本地宫殿图片体积超过 5 MB，导出完整备份文件可能较大；也可选择「仅导出记录（不含图）」。
          </div>
        )}

        <div className="btn-pair">
          <button
            type="button"
            className="btn-primary"
            disabled={backupBusy}
            onClick={() => onExportBackup(true)}
          >
            {backupBusy ? '正在处理…' : imageStats.count > 0 ? '导出备份（含图）' : '导出备份'}
          </button>
          <button
            type="button"
            className="btn-secondary"
            disabled={backupBusy}
            onClick={() => fileInputRef.current?.click()}
          >
            导入恢复
          </button>
        </div>

        {imageStats.count > 0 && (
          <button
            type="button"
            className="backup-lite-btn"
            disabled={backupBusy}
            data-testid="backup-export-lite"
            onClick={() => onExportBackup(false)}
          >
            仅导出记录（不含宫殿图片）
          </button>
        )}

        <input
          ref={fileInputRef}
          type="file"
          accept=".json,application/json"
          aria-label="选择备份文件"
          style={{ display: 'none' }}
          onChange={onSelectImportFile}
        />

        {pendingImport && (
          <div className="backup-confirm" role="region" aria-label="确认导入备份">
            <div className="backup-confirm-t">确认恢复「{pendingImport.fileName}」？</div>
            <p className="muted">
              将覆盖本机训练数据（含 {pendingImport.summary.testCount} 条测验、{pendingImport.summary.checkedDays} 天打卡、{pendingImport.summary.wrongCount} 道错题、{pendingImport.summary.sceneCount} 张宫殿画面
              {pendingImport.imageCount > 0 ? `，含 ${pendingImport.imageCount} 张离线原图` : ''}
              ），不影响 API Key 配置。
            </p>
            <div className="btn-pair">
              <button type="button" className="btn-primary" disabled={backupBusy} onClick={onConfirmImport}>
                确认恢复
              </button>
              <button type="button" className="btn-secondary" onClick={() => setPendingImport(null)}>
                取消
              </button>
            </div>
          </div>
        )}

        {confirmClear ? (
          <div className="backup-confirm is-danger" role="region" aria-label="确认清空训练数据">
            <div className="backup-confirm-t error-text">确定清空全部训练数据？</div>
            <p className="muted">
              测验分数、学习记录、错题本、今日进度与宫殿画面将被清除且不可撤销，生图 API Key 会保留。
            </p>
            <div className="btn-pair">
              <button
                type="button"
                className="btn-primary backup-danger-btn"
                onClick={onConfirmClearTraining}
              >
                确认清空
              </button>
              <button type="button" className="btn-secondary" onClick={() => setConfirmClear(false)}>
                取消
              </button>
            </div>
          </div>
        ) : (
          <button
            type="button"
            className="backup-reset-link"
            disabled={!summary.hasAnyData}
            onClick={() => {
              setPendingImport(null);
              setBackupMsg(null);
              setConfirmClear(true);
            }}
          >
            清空训练数据
          </button>
        )}

        {backupMsg && (
          <p
            role="status"
            className={backupMsg.kind === 'error' ? 'error-text backup-msg' : 'success-text backup-msg'}
          >
            {backupMsg.text}
          </p>
        )}
      </section>
    </Layout>
  );
}
