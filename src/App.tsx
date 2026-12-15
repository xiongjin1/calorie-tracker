import { useEffect, useMemo, useState } from 'react';
import {
  Bookmark,
  Camera,
  Flame,
  SlidersHorizontal,
  TrendingUp,
} from 'lucide-react';
import type {
  AISettings,
  AppBackupPayload,
  FavoriteFoodItem,
  FoodLogEntry,
  MealType,
  SupplementItem,
  SupplementLogMap,
  ThemeMode,
  UserProfile,
  WaterMap,
  WeightEntry,
  WorkoutEntry,
} from './types';
import {
  calculateNutritionTargets,
  getDateOffsetStr,
  getTodayDateStr,
  GOAL_CONFIG,
  MEAL_CONFIG,
} from './utils/nutrition';
import {
  loadAISettings,
  loadFavorites,
  loadLogs,
  loadProfile,
  loadSupplementLogs,
  loadSupplements,
  loadThemeMode,
  loadWater,
  loadWeights,
  loadWorkouts,
  saveAISettings,
  saveFavorites,
  saveLogs,
  saveProfile,
  saveSupplementLogs,
  saveSupplements,
  saveThemeMode,
  saveWater,
  saveWeights,
  saveWorkouts,
} from './utils/storage';
import { TodayView } from './components/TodayView';
import { TrendsView } from './components/TrendsView';
import { FavoritesView } from './components/FavoritesView';
import { ProfileView } from './components/ProfileView';
import { PhotoAnalyzerModal } from './components/PhotoAnalyzerModal';
import { FoodSearchModal } from './components/FoodSearchModal';
import { WorkoutModal } from './components/WorkoutModal';
import { EditFoodLogModal } from './components/EditFoodLogModal';

type Tab = 'today' | 'trends' | 'favorites' | 'profile';

export default function App() {
  const [activeTab, setActiveTab] = useState<Tab>('today');
  const [selectedDate, setSelectedDate] = useState<string>(getTodayDateStr());
  const [profile, setProfile] = useState<UserProfile>(() => loadProfile());
  const [logs, setLogs] = useState<FoodLogEntry[]>(() => loadLogs());
  const [workouts, setWorkouts] = useState<WorkoutEntry[]>(() => loadWorkouts());
  const [weights, setWeights] = useState<WeightEntry[]>(() => loadWeights());
  const [water, setWater] = useState<WaterMap>(() => loadWater());
  const [supplements, setSupplements] = useState<SupplementItem[]>(() => loadSupplements());
  const [supplementLogs, setSupplementLogs] = useState<SupplementLogMap>(() =>
    loadSupplementLogs()
  );
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => loadThemeMode());
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );
  const [favorites, setFavorites] = useState<FavoriteFoodItem[]>(() => loadFavorites());
  const [aiSettings, setAiSettings] = useState<AISettings>(() => loadAISettings());

  const [photoModalMeal, setPhotoModalMeal] = useState<MealType | null | undefined>(undefined);
  const [searchModalMeal, setSearchModalMeal] = useState<MealType | null | undefined>(undefined);
  const [workoutModalOpen, setWorkoutModalOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<FoodLogEntry | null>(null);
  const [toast, setToast] = useState<string | null>(null);
  const [lastDeletedEntry, setLastDeletedEntry] = useState<FoodLogEntry | null>(null);

  const showToast = (msg: string, deletedEntry: FoodLogEntry | null = null) => {
    setToast(msg);
    setLastDeletedEntry(deletedEntry);
  };

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const handler = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', handler);
    return () => mq.removeEventListener('change', handler);
  }, []);

  const isDarkTheme =
    themeMode === 'dark' || (themeMode === 'system' && systemPrefersDark);

  useEffect(() => {
    document.documentElement.dataset.theme = isDarkTheme ? 'dark' : 'light';
  }, [isDarkTheme]);

  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => {
      setToast(null);
      setLastDeletedEntry(null);
    }, lastDeletedEntry ? 4200 : 2600);
    return () => clearTimeout(timer);
  }, [toast, lastDeletedEntry]);

  const targets = useMemo(() => calculateNutritionTargets(profile), [profile]);

  const selectedDayWorkouts = useMemo(
    () => workouts.filter((w) => w.date === selectedDate),
    [workouts, selectedDate]
  );

  const selectedDayExerciseBurn = useMemo(
    () => selectedDayWorkouts.reduce((s, w) => s + w.caloriesBurned, 0),
    [selectedDayWorkouts]
  );

  const effectiveTargetCalories =
    targets.calories +
    (profile.includeExerciseInBudget !== false ? selectedDayExerciseBurn : 0);

  const selectedDayCalories = useMemo(
    () =>
      logs
        .filter((l) => l.date === selectedDate)
        .reduce((sum, item) => sum + item.calories, 0),
    [logs, selectedDate]
  );

  const selectedDayProtein = useMemo(
    () =>
      Math.round(
        logs
          .filter((l) => l.date === selectedDate)
          .reduce((sum, item) => sum + item.protein, 0) * 10
      ) / 10,
    [logs, selectedDate]
  );

  const yesterdayStr = getDateOffsetStr(selectedDate, -1);
  const yesterdayHasLogs = useMemo(
    () => logs.some((l) => l.date === yesterdayStr),
    [logs, yesterdayStr]
  );

  const handleUpdateProfile = (next: UserProfile) => {
    setProfile(next);
    saveProfile(next);
  };

  const handleUpdateAISettings = (next: AISettings) => {
    setAiSettings(next);
    saveAISettings(next);
  };

  const handleAddEntries = (newEntries: FoodLogEntry[]) => {
    const addedKcal = newEntries.reduce((s, e) => s + e.calories, 0);
    const updated = [...newEntries, ...logs];
    setLogs(updated);
    saveLogs(updated);

    const newTotal = selectedDayCalories + addedKcal;
    if (newTotal > effectiveTargetCalories) {
      showToast(
        `已记录 +${addedKcal} kcal，今日已超标 ${newTotal - effectiveTargetCalories} kcal！`
      );
    } else {
      showToast(
        `已记录 +${addedKcal} kcal，今日还可摄入 ${effectiveTargetCalories - newTotal} kcal`
      );
    }
  };

  const handleDeleteLog = (id: string) => {
    const target = logs.find((l) => l.id === id) || null;
    const updated = logs.filter((l) => l.id !== id);
    setLogs(updated);
    saveLogs(updated);
    showToast(
      target ? `已删除「${target.name}」` : '已删除该条饮食记录',
      target
    );
  };

  const handleUndoDelete = () => {
    if (!lastDeletedEntry) return;
    const restored = [lastDeletedEntry, ...logs];
    setLogs(restored);
    saveLogs(restored);
    showToast(`已恢复「${lastDeletedEntry.name}」`);
  };

  const handleUpdateLog = (updatedEntry: FoodLogEntry) => {
    const updated = logs.map((l) => (l.id === updatedEntry.id ? updatedEntry : l));
    setLogs(updated);
    saveLogs(updated);
    showToast(`已更新「${updatedEntry.name}」（${updatedEntry.calories} kcal）`);
  };

  const handleQuickChangeMealType = (id: string, nextMealType: MealType) => {
    const target = logs.find((l) => l.id === id);
    if (!target || target.mealType === nextMealType) return;
    const updated = logs.map((l) =>
      l.id === id ? { ...l, mealType: nextMealType } : l
    );
    setLogs(updated);
    saveLogs(updated);
    showToast(`已将「${target.name}」移到${MEAL_CONFIG[nextMealType].label}`);
  };

  const handleQuickReAddFood = (entry: FoodLogEntry, targetMealType: MealType) => {
    handleAddEntries([
      {
        ...entry,
        id: `${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        date: selectedDate,
        mealType: targetMealType,
        createdAt: new Date().toISOString(),
      },
    ]);
  };

  const handleToggleSupplement = (supplementId: string) => {
    const current = supplementLogs[selectedDate] || [];
    const exists = current.includes(supplementId);
    const nextList = exists
      ? current.filter((id) => id !== supplementId)
      : [...current, supplementId];
    const next = { ...supplementLogs, [selectedDate]: nextList };
    setSupplementLogs(next);
    saveSupplementLogs(next);
    const item = supplements.find((s) => s.id === supplementId);
    if (item) {
      showToast(exists ? `已取消「${item.name}」打卡` : `💊 已打卡「${item.name}」`);
    }
  };

  const handleAddSupplement = (name: string) => {
    const trimmed = name.trim();
    if (!trimmed) return;
    if (supplements.some((s) => s.name === trimmed)) {
      showToast(`「${trimmed}」已在补剂列表中`);
      return;
    }
    const next = [
      ...supplements,
      { id: `sup-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`, name: trimmed },
    ];
    setSupplements(next);
    saveSupplements(next);
    showToast(`已添加补剂「${trimmed}」`);
  };

  const handleRemoveSupplement = (supplementId: string) => {
    if (supplements.length <= 1) return;
    const next = supplements.filter((s) => s.id !== supplementId);
    setSupplements(next);
    saveSupplements(next);
    showToast('已移除该补剂');
  };

  const handleUpdateThemeMode = (mode: ThemeMode) => {
    setThemeMode(mode);
    saveThemeMode(mode);
  };

  const handleToggleDarkTheme = () => {
    handleUpdateThemeMode(isDarkTheme ? 'light' : 'dark');
  };

  const handleCopyYesterdayLogs = () => {
    const yLogs = logs.filter((l) => l.date === yesterdayStr);
    if (yLogs.length === 0) return;
    const now = new Date().toISOString();
    const copied: FoodLogEntry[] = yLogs.map((item, idx) => ({
      ...item,
      id: `${Date.now()}-${idx}-${Math.random().toString(36).slice(2, 6)}`,
      date: selectedDate,
      createdAt: now,
    }));
    handleAddEntries(copied);
    setActiveTab('today');
  };

  const handleToggleFavoriteFromLog = (entry: FoodLogEntry) => {
    const existing = favorites.find(
      (f) => f.name === entry.name && f.grams === entry.grams
    );
    if (existing) {
      const next = favorites.filter((f) => f.id !== existing.id);
      setFavorites(next);
      saveFavorites(next);
      showToast(`已从常用餐单移除「${entry.name}」`);
    } else {
      const next: FavoriteFoodItem[] = [
        {
          id: `fav-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          name: entry.name,
          grams: entry.grams,
          calories: entry.calories,
          protein: entry.protein,
          carbs: entry.carbs,
          fat: entry.fat,
          defaultMealType: entry.mealType,
          createdAt: new Date().toISOString(),
        },
        ...favorites,
      ];
      setFavorites(next);
      saveFavorites(next);
      showToast(`⭐ 已收藏「${entry.name}」到常用餐单`);
    }
  };

  const handleRemoveFavorite = (id: string) => {
    const next = favorites.filter((f) => f.id !== id);
    setFavorites(next);
    saveFavorites(next);
    showToast('已取消收藏');
  };

  const handleAddWorkout = (entry: WorkoutEntry) => {
    const next = [entry, ...workouts];
    setWorkouts(next);
    saveWorkouts(next);
    showToast(`🏋️ 锻炼打卡成功！消耗 ${entry.caloriesBurned} kcal`);
  };

  const handleDeleteWorkout = (id: string) => {
    const next = workouts.filter((w) => w.id !== id);
    setWorkouts(next);
    saveWorkouts(next);
    showToast('已更新今日锻炼状态');
  };

  const handleToggleIncludeExercise = () => {
    const next = {
      ...profile,
      includeExerciseInBudget: profile.includeExerciseInBudget === false,
    };
    handleUpdateProfile(next);
  };

  const handleAdjustWater = (deltaMl: number) => {
    const current = water[selectedDate] || 0;
    const nextVal = Math.max(0, Math.min(8000, current + deltaMl));
    const next = { ...water, [selectedDate]: nextVal };
    setWater(next);
    saveWater(next);
    if (deltaMl > 0) {
      showToast(`💧 饮水 +${deltaMl}ml（今日累计 ${nextVal}ml）`);
    } else if (deltaMl < 0) {
      showToast(`💧 饮水 ${deltaMl}ml（今日累计 ${nextVal}ml）`);
    }
  };

  const handleSetWater = (totalMl: number) => {
    const nextVal = Math.max(0, Math.min(8000, Math.round(totalMl)));
    const next = { ...water, [selectedDate]: nextVal };
    setWater(next);
    saveWater(next);
    showToast(`💧 今日饮水总量已设为 ${nextVal}ml`);
  };

  const handleLogWeight = (weightKg: number, date: string) => {
    const filtered = weights.filter((w) => w.date !== date);
    const next = [...filtered, { date, weightKg }].sort((a, b) =>
      a.date.localeCompare(b.date)
    );
    setWeights(next);
    saveWeights(next);
    // Sync current weight in profile so formulas stay up to date
    handleUpdateProfile({ ...profile, weightKg });
    showToast(`⚖️ 已记录今日体重 ${weightKg}kg，并同步更新目标公式`);
  };

  const handleUpdateTargetWeight = (targetWeightKg: number) => {
    handleUpdateProfile({ ...profile, targetWeightKg });
    showToast(`已更新目标体重为 ${targetWeightKg}kg`);
  };

  const handleExportBackup = () => {
    const payload: AppBackupPayload = {
      version: 2,
      exportedAt: new Date().toISOString(),
      profile,
      logs,
      workouts,
      weights,
      water,
      supplements,
      supplementLogs,
      favorites,
    };
    const blob = new Blob([JSON.stringify(payload, null, 2)], {
      type: 'application/json',
    });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `qingkaji-backup-${getTodayDateStr()}.json`;
    a.click();
    URL.revokeObjectURL(url);
    showToast('已导出 JSON 备份文件');
  };

  const handleImportBackup = async (file: File) => {
    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Partial<AppBackupPayload>;
      if (!parsed || typeof parsed !== 'object' || !parsed.profile) {
        throw new Error('无效的备份文件格式');
      }
      if (parsed.profile) handleUpdateProfile({ ...profile, ...parsed.profile });
      if (Array.isArray(parsed.logs)) {
        setLogs(parsed.logs);
        saveLogs(parsed.logs);
      }
      if (Array.isArray(parsed.workouts)) {
        setWorkouts(parsed.workouts);
        saveWorkouts(parsed.workouts);
      }
      if (Array.isArray(parsed.weights)) {
        setWeights(parsed.weights);
        saveWeights(parsed.weights);
      }
      if (parsed.water && typeof parsed.water === 'object') {
        setWater(parsed.water);
        saveWater(parsed.water);
      }
      if (Array.isArray(parsed.supplements) && parsed.supplements.length > 0) {
        setSupplements(parsed.supplements);
        saveSupplements(parsed.supplements);
      }
      if (parsed.supplementLogs && typeof parsed.supplementLogs === 'object') {
        setSupplementLogs(parsed.supplementLogs);
        saveSupplementLogs(parsed.supplementLogs);
      } else if (parsed.vitamins && typeof parsed.vitamins === 'object') {
        const migrated: SupplementLogMap = {};
        for (const [d, taken] of Object.entries(parsed.vitamins)) {
          if (taken) migrated[d] = ['sup-multivitamin'];
        }
        setSupplementLogs(migrated);
        saveSupplementLogs(migrated);
      }
      if (Array.isArray(parsed.favorites)) {
        setFavorites(parsed.favorites);
        saveFavorites(parsed.favorites);
      }
      showToast('✅ 备份数据已成功恢复！');
    } catch {
      showToast('导入失败：请选择有效的轻卡记 JSON 备份文件');
    }
  };

  const handleClearTodayLogs = () => {
    const today = getTodayDateStr();
    const updated = logs.filter((l) => l.date !== today);
    setLogs(updated);
    saveLogs(updated);
    showToast('已清空今日所有饮食记录');
  };

  return (
    <div className="app-shell">
      {toast && (
        <div
          className="toast"
          style={{ display: 'flex', alignItems: 'center', gap: 10 }}
        >
          <span>{toast}</span>
          {lastDeletedEntry && (
            <button
              onClick={handleUndoDelete}
              style={{
                border: 'none',
                background: '#10B981',
                color: '#fff',
                borderRadius: 999,
                padding: '3px 10px',
                fontSize: 12,
                fontWeight: 700,
                cursor: 'pointer',
                whiteSpace: 'nowrap',
              }}
            >
              撤销
            </button>
          )}
        </div>
      )}

      <main className="main-content">
        {activeTab === 'today' && (
          <TodayView
            selectedDate={selectedDate}
            onSelectDate={setSelectedDate}
            profile={profile}
            targets={targets}
            allLogs={logs}
            dayWorkouts={selectedDayWorkouts}
            waterMl={water[selectedDate] || 0}
            supplements={supplements}
            checkedSupplementIds={supplementLogs[selectedDate] || []}
            isDarkTheme={isDarkTheme}
            favorites={favorites}
            onDeleteLog={handleDeleteLog}
            onEditLog={(entry) => setEditingEntry(entry)}
            onQuickChangeMealType={handleQuickChangeMealType}
            onQuickReAddFood={handleQuickReAddFood}
            onToggleFavoriteFromLog={handleToggleFavoriteFromLog}
            onCopyYesterdayLogs={handleCopyYesterdayLogs}
            onOpenPhotoModal={(meal) => setPhotoModalMeal(meal ?? null)}
            onOpenSearchModal={(meal) => setSearchModalMeal(meal ?? null)}
            onOpenWorkoutModal={() => setWorkoutModalOpen(true)}
            onDeleteWorkout={handleDeleteWorkout}
            onToggleIncludeExercise={handleToggleIncludeExercise}
            onAdjustWater={handleAdjustWater}
            onSetWater={handleSetWater}
            onToggleSupplement={handleToggleSupplement}
            onAddSupplement={handleAddSupplement}
            onRemoveSupplement={handleRemoveSupplement}
            onToggleDarkTheme={handleToggleDarkTheme}
            onGoToProfile={() => setActiveTab('profile')}
          />
        )}

        {activeTab === 'trends' && (
          <TrendsView
            profile={profile}
            targets={targets}
            logs={logs}
            workouts={workouts}
            weights={weights}
            water={water}
            supplementLogs={supplementLogs}
            selectedDate={selectedDate}
            onSelectDateAndGoToday={(d) => {
              setSelectedDate(d);
              setActiveTab('today');
            }}
            onLogWeight={handleLogWeight}
            onUpdateTargetWeight={handleUpdateTargetWeight}
          />
        )}

        {activeTab === 'favorites' && (
          <FavoritesView
            selectedDate={selectedDate}
            favorites={favorites}
            yesterdayHasLogs={yesterdayHasLogs}
            onAddEntries={handleAddEntries}
            onRemoveFavorite={handleRemoveFavorite}
            onCopyYesterdayLogs={handleCopyYesterdayLogs}
          />
        )}

        {activeTab === 'profile' && (
          <ProfileView
            profile={profile}
            targets={targets}
            aiSettings={aiSettings}
            themeMode={themeMode}
            onUpdateProfile={handleUpdateProfile}
            onUpdateAISettings={handleUpdateAISettings}
            onUpdateThemeMode={handleUpdateThemeMode}
            onExportBackup={handleExportBackup}
            onImportBackup={handleImportBackup}
            onClearTodayLogs={handleClearTodayLogs}
          />
        )}
      </main>

      {/* Mobile 5-slot Bottom Navigation */}
      <nav className="bottom-nav" aria-label="主导航">
        <button
          className={`nav-item ${activeTab === 'today' ? 'active' : ''}`}
          onClick={() => setActiveTab('today')}
        >
          <Flame size={21} />
          <span>今日</span>
        </button>

        <button
          className={`nav-item ${activeTab === 'trends' ? 'active' : ''}`}
          onClick={() => setActiveTab('trends')}
        >
          <TrendingUp size={21} />
          <span>趋势</span>
        </button>

        <button
          className="nav-fab"
          aria-label="AI 拍照或文字算热量"
          onClick={() => setPhotoModalMeal(null)}
        >
          <Camera size={25} />
        </button>

        <button
          className={`nav-item ${activeTab === 'favorites' ? 'active' : ''}`}
          onClick={() => setActiveTab('favorites')}
        >
          <Bookmark size={21} />
          <span>餐单</span>
        </button>

        <button
          className={`nav-item ${activeTab === 'profile' ? 'active' : ''}`}
          onClick={() => setActiveTab('profile')}
        >
          <SlidersHorizontal size={21} />
          <span>设置</span>
        </button>
      </nav>

      {/* Modals */}
      {photoModalMeal !== undefined && (
        <PhotoAnalyzerModal
          initialMealType={photoModalMeal || undefined}
          selectedDate={selectedDate}
          aiSettings={aiSettings}
          todayCalories={selectedDayCalories}
          targetCalories={effectiveTargetCalories}
          remainingProtein={Math.max(0, Math.round((targets.protein - selectedDayProtein) * 10) / 10)}
          goalLabel={GOAL_CONFIG[profile.goal].label}
          onClose={() => setPhotoModalMeal(undefined)}
          onAddEntries={handleAddEntries}
          onGoToSettings={() => setActiveTab('profile')}
        />
      )}

      {searchModalMeal !== undefined && (
        <FoodSearchModal
          initialMealType={searchModalMeal || undefined}
          selectedDate={selectedDate}
          todayCalories={selectedDayCalories}
          targetCalories={effectiveTargetCalories}
          allLogs={logs}
          onClose={() => setSearchModalMeal(undefined)}
          onAddEntries={handleAddEntries}
        />
      )}

      {workoutModalOpen && (
        <WorkoutModal
          selectedDate={selectedDate}
          weightKg={profile.weightKg}
          onClose={() => setWorkoutModalOpen(false)}
          onAddWorkout={handleAddWorkout}
        />
      )}

      {editingEntry && (
        <EditFoodLogModal
          entry={editingEntry}
          todayCalories={selectedDayCalories}
          targetCalories={effectiveTargetCalories}
          onClose={() => setEditingEntry(null)}
          onSave={handleUpdateLog}
          onDelete={handleDeleteLog}
        />
      )}
    </div>
  );
}
