# 避難経路マップ

**APIキー不要・完全無料**で動作する避難所・避難経路表示アプリ。

使用ライブラリ：Leaflet（地図）/ OpenStreetMap（地図タイル）/ Nominatim（住所検索）/ OSRM（経路計算）

---

## 機能一覧

| 機能 | 説明 |
|------|------|
| 避難所表示 | 地図上に避難所マーカーをタイプ別カラーで表示 |
| 住所検索 | 地名・住所から現在地を設定（Nominatim） |
| GPS現在地 | ブラウザの位置情報から現在地を取得 |
| 経路案内 | 最寄り避難所または選択した避難所への経路を表示（徒歩・車） |
| 進行方向矢印 | ルート上に約80m間隔で進行方向の矢印を表示 |
| ステップ一覧 | 右パネルに曲がり角などの案内を一覧表示、クリックで地図移動 |

---

## セットアップ

### 1. リポジトリをクローン

```bash
git clone git@github.com:<あなたのユーザー名>/ar-evacuation-demo.git
cd ar-evacuation-demo
```

### 2. ローカルで起動

**APIキーは不要です。** 簡易サーバーを起動してブラウザで開くだけで動きます。

```bash
# Python 3
cd web
python -m http.server 8080
# → http://localhost:8080 にアクセス

# Node.js
cd web
npx serve .
```

> `index.html` をブラウザで直接開いてもほぼ動きますが、GPS機能はHTTPS環境が必要です。

---

## ファイル構成

```
ar-evacuation-demo/
├── web/
│   └── index.html    メインアプリ（これ1ファイルで完結）
├── .gitignore
└── README.md
```

---

## 避難所データの追加・編集

`web/index.html` の以下の部分を編集してください：

```js
const SHELTERS = [
  { name: "清水小学校",   lat: 35.015,  lon: 138.492,  type: "school" },
  { name: "清水駅西公園", lat: 35.012,  lon: 138.490,  type: "park"   },
  { name: "清水区役所",   lat: 35.0135, lon: 138.4935, type: "city"   },
  // ← ここに追加
];
```

- `type` は `"school"` / `"park"` / `"city"` でアイコン色が変わります
- 緯度・経度は [OpenStreetMap](https://www.openstreetmap.org/) で場所を右クリック →「この地点の住所を調べる」で確認できます

---

## チームでの開発（GitHub プライベートリポジトリ）

メンバーを招待するには：

1. GitHubリポジトリページ → **Settings → Collaborators → Add people**
2. メンバーのGitHubアカウントを追加して招待
3. 招待を受けたメンバーは `git clone` するだけで **追加設定なし** で動かせます

ブランチ運用の推奨：

- `main`：動作確認済みの安定版
- `feature/xxx`：機能追加用の作業ブランチ

---

## 今後の拡張案

- [ ] 避難所データをCSV/JSONファイルから動的に読み込む
- [ ] 複数ルートの比較表示
- [ ] ハザードマップレイヤーの追加（国土地理院タイル）
- [ ] オフライン対応（PWA化・タイルキャッシュ）
- [ ] スマホ向けレイアウト最適化
