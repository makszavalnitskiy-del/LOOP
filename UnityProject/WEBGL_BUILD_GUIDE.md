# Сборка LOOP для браузера

## Через Unity Build Automation

В [Unity Dashboard](https://cloud.unity.com/) открой проект LOOP и раздел Build Automation. Перед запуском проверь бесплатный тариф DevOps и доступные минуты сборки. Оставь автосборку выключенной. Для пробной сборки достаточно одного задания.

| Поле | Значение |
|---|---|
| Source control | Manual setup → Git |
| Source control provider URL | `git@github.com:makszavalnitskiy-del/LOOP.git` |
| Branch | `unity/2-5d-rebuild-foundation` |
| Project subfolder path | `UnityProject` |
| Platform | WebGL |
| Unity version | Auto detect из `ProjectSettings/ProjectVersion.txt` |
| Builder | Windows, стандартная машина в пределах бесплатного тарифа |
| Advanced settings → Pre-Export Method | `Loop.UnityGame.EditorTools.LoopWebBuild.PreExport` |

Для открытого репозитория используй ручную настройку Git без передачи личного токена. Метод PreExport проверяет ресурсы, подключает сцену и настраивает веб-шаблон. Запуском сборки и каталогом результата управляет Unity. Оставь поле со списком сцен по умолчанию. После экспорта проверяются файлы, на которые ссылается index.html, и заголовок WebAssembly.

[Подключение Git](https://docs.unity.com/en-us/build-automation/get-started-with-build-automation/connect-your-version-control-system) · [Настройки сборки](https://docs.unity.com/en-us/build-automation/basic-build-configuration/overview) · [Методы до и после экспорта](https://docs.unity.com/en-us/build-automation/advanced-build-configuration/run-custom-scripts-during-the-build-process)

## Через Unity Editor или GameCI

В Unity 6000.0.35f1 с модулем Web Build Support открой папку UnityProject. Для ввода должен быть доступен классический Input Manager. Выбери платформу Web и команду **LOOP → Build Web 1080p**. Выходная папка в корне репозитория — `build/WebGL`. В ней должны быть index.html, display.js, SoundFX.js и файлы Unity в Build.

Для автоматической сборки с уже активированной копией Unity используй из корня репозитория следующую команду.

```sh
Unity -batchmode -nographics -projectPath "$PWD/UnityProject" -buildTarget WebGL -executeMethod Loop.UnityGame.EditorTools.LoopWebBuild.Build -logFile -
```

Метод проверяет список уровней и шейдеры, выбирает сцену и шаблон, отключает сжатие для статического сервера и возвращает ошибку при срыве сборки. Шаблон задаёт буфер 1920 × 1080 при 16:9. Короткая сторона буфера сохраняет 1080 пикселей, длинная ограничена 3840. Для вертикального окна поворачиваются и изображение, и координаты ввода.

Для GameCI нужна настроенная лицензия Unity. Данные активации хранятся только в защищённых настройках сборочной среды. В репозитории нет учётных данных. Успех задания campaign в GitHub означает прохождение тестов. Для публикации через этот путь нужны выполненное задание Build LOOP for browser и архив LOOP-Unity-WebGL.

## Проверка готовой игры

Проверять результат следует по HTTP с поддержкой application/wasm. До замены действующего сайта проверь загрузку, перенос сохранений, захват шара, смену уровня, звук и возврат из паузы на iPhone и настольном браузере.
