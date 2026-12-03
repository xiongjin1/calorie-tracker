const { getTodayDateStr } = require('../../lib/nutrition');
const { restoreBackup } = require('../../lib/model');

module.exports = {
  setupPrivacy() {
    if (!wx.onNeedPrivacyAuthorization) return;
    const listener = (resolve) => {
      this.resolvePrivacy = resolve;
      this.setData({ privacyOpen: true });
    };
    wx.onNeedPrivacyAuthorization(listener);
    if (wx.offNeedPrivacyAuthorization) this.removePrivacyListener = () => wx.offNeedPrivacyAuthorization(listener);
  },

  openPrivacyContract() {
    wx.openPrivacyContract({ fail: () => this.notify('暂时无法打开小程序隐私保护指引') });
  },

  acceptPrivacy() { this.finishPrivacy(true); },
  rejectPrivacy() { this.finishPrivacy(false); },
  finishPrivacy(agreed) {
    if (this.resolvePrivacy) {
      this.resolvePrivacy(agreed ? { event: 'agree', buttonId: 'privacy-agree' } : { event: 'disagree' });
      this.resolvePrivacy = null;
    }
    this.setData({ privacyOpen: false });
  },

  exportBackup() {
    const { profile, logs, workouts, weights, water, favorites } = this.records;
    const text = JSON.stringify({ version: 2, exportedAt: new Date().toISOString(),
      profile, logs, workouts, weights, water, favorites }, null, 2);
    const canShareFile = wx.canIUse('shareFileMessage');
    wx.showActionSheet({
      itemList: canShareFile ? ['发送 JSON 文件到微信', '复制 JSON 文本'] : ['复制 JSON 文本'],
      success: ({ tapIndex }) => {
        if (!canShareFile || tapIndex === 1) {
          wx.setClipboardData({ data: text, fail: () => this.notify('复制备份失败') });
          return;
        }
        const fileName = 'qingkaji-backup-' + getTodayDateStr() + '.json';
        const filePath = wx.env.USER_DATA_PATH + '/backup-' + Date.now() + '.json';
        const fs = wx.getFileSystemManager();
        fs.writeFile({
          filePath, data: text, encoding: 'utf8',
          success: () => wx.shareFileMessage({
            filePath, fileName,
            fail: ({ errMsg }) => { if (!/cancel/i.test(errMsg || '')) this.notify('发送失败，可改用复制 JSON'); },
            complete: () => fs.unlink({ filePath, fail() {} }),
          }),
          fail: () => this.notify('无法写入备份文件'),
        });
      },
    });
  },

  importBackup() {
    wx.showActionSheet({
      itemList: ['从微信聊天选择 JSON 文件', '从剪贴板粘贴 JSON'],
      success: ({ tapIndex }) => {
        if (tapIndex === 1) {
          wx.getClipboardData({ success: ({ data }) => this.confirmBackup(data),
            fail: () => this.notify('无法读取剪贴板') });
          return;
        }
        wx.chooseMessageFile({
          count: 1, type: 'file', extension: ['json'],
          success: ({ tempFiles }) => wx.getFileSystemManager().readFile({
            filePath: tempFiles[0].path, encoding: 'utf8',
            success: ({ data }) => this.confirmBackup(data),
            fail: () => this.notify('无法读取备份文件'),
          }),
          fail: ({ errMsg }) => { if (!/cancel/i.test(errMsg || '')) this.notify('无法选择微信聊天文件'); },
        });
      },
    });
  },

  confirmBackup(text) {
    try {
      restoreBackup(text, this.records);
    } catch {
      this.notify('请选择有效的轻卡记 JSON 备份');
      return;
    }
    wx.showModal({
      title: '恢复备份', content: '备份中包含的记录和身体设置将替换当前对应数据。',
      confirmText: '恢复',
      success: ({ confirm }) => {
        if (!confirm) return;
        try {
          if (this.commit(restoreBackup(text, this.records))) this.notify('备份已恢复');
        } catch {
          this.notify('备份恢复失败');
        }
      },
    });
  },
};
