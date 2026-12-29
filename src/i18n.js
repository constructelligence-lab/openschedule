/* The interface in other languages. One row per phrase: English, then es fr de pt it pl tr ar hi zh ja ko.
 * {n} is a number, {0} {1} are anything. Whatever has no row is shown in English. These were written by a machine and have not been
 * checked by native speakers in the trade: corrections are welcome, one row at a time. */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  else root.OSLang = api;
})(typeof self !== 'undefined' ? self : this, function () {
  'use strict';
  const LANGS = { en: 'English', es: 'Español', fr: 'Français', de: 'Deutsch', pt: 'Português', it: 'Italiano', pl: 'Polski', tr: 'Türkçe', ar: 'العربية', hi: 'हिन्दी', zh: '中文', ja: '日本語', ko: '한국어' }, ORDER = Object.keys(LANGS).slice(1);
  const ROWS = `
Draft|Borrador|Brouillon|Entwurf|Rascunho|Bozza|Wersja robocza|Taslak|مسودة|मसौदा|草稿|下書き|초안
For review|Para revisión|Pour examen|Zur Prüfung|Para revisão|Per revisione|Do przeglądu|İnceleme için|للمراجعة|समीक्षा हेतु|供审阅|確認用|검토용
For approval|Para aprobación|Pour approbation|Zur Genehmigung|Para aprovação|Per approvazione|Do zatwierdzenia|Onay için|للاعتماد|अनुमोदन हेतु|供批准|承認用|승인용
Not for construction|No apto para construcción|Ne pas utiliser pour construction|Nicht zur Ausführung|Não usar para construção|Non per costruzione|Nie do realizacji|Yapım için değildir|ليس للتنفيذ|निर्माण हेतु नहीं|不得用于施工|施工用ではない|시공용 아님
Superseded|Sustituido|Remplacé|Überholt|Substituído|Superato|Nieaktualne|Geçersiz|ملغى|अप्रचलित|已作废|旧版|구버전
Company logo and details|Logotipo y datos de la empresa|Logo et coordonnées de l’entreprise|Firmenlogo und Angaben|Logótipo e dados da empresa|Logo e dati dell’azienda|Logo i dane firmy|Şirket logosu ve bilgileri|شعار الشركة وبياناتها|कंपनी का लोगो और विवरण|公司标志和信息|会社のロゴと情報|회사 로고 및 정보
Watermark|Marca de agua|Filigrane|Wasserzeichen|Marca d’água|Filigrana|Znak wodny|Filigran|علامة مائية|वॉटरमार्क|水印|透かし|워터마크
Paper|Papel|Papier|Papier|Papel|Carta|Papier|Kâğıt|الورق|काग़ज़|纸张|用紙|용지
Schedule|Programa|Planning|Terminplan|Cronograma|Programma|Harmonogram|Program|الجدول|शेड्यूल|进度计划|工程表|공정표
Look-ahead|Próximas semanas|Semaines à venir|Vorschau|Próximas semanas|Prossime settimane|Najbliższe tygodnie|Önümüzdeki haftalar|الأسابيع القادمة|आगामी सप्ताह|近期计划|直近の予定|단기 공정
Locations|Ubicaciones|Zones|Bereiche|Locais|Zone|Lokalizacje|Mahaller|المواقع|स्थान|施工部位|場所|위치
Health|Calidad|Qualité|Prüfung|Qualidade|Qualità|Jakość|Kalite|الجودة|गुणवत्ता|计划检查|品質チェック|품질 점검
Progress|Avance|Avancement|Fortschritt|Progresso|Avanzamento|Postęp|İlerleme|التقدم|प्रगति|进度|進捗|진척
Compare|Comparar|Comparer|Vergleich|Comparar|Confronta|Porównaj|Karşılaştır|مقارنة|तुलना|对比|比較|비교
Delays|Retrasos|Retards|Verzug|Atrasos|Ritardi|Opóźnienia|Gecikmeler|التأخيرات|विलंब|延误|遅延|지연
Stays in this browser|No sale de este navegador|Reste dans ce navigateur|Bleibt in diesem Browser|Fica neste navegador|Resta in questo browser|Zostaje w tej przeglądarce|Bu tarayıcıda kalır|يبقى في هذا المتصفح|इसी ब्राउज़र में रहता है|仅保存在此浏览器|このブラウザ内に保存|이 브라우저에만 저장
Open file|Abrir archivo|Ouvrir un fichier|Datei öffnen|Abrir arquivo|Apri file|Otwórz plik|Dosya aç|فتح ملف|फ़ाइल खोलें|打开文件|ファイルを開く|파일 열기
Export|Exportar|Exporter|Exportieren|Exportar|Esporta|Eksportuj|Dışa aktar|تصدير|निर्यात|导出|書き出し|내보내기
More|Más|Plus|Mehr|Mais|Altro|Więcej|Diğer|المزيد|अधिक|更多|その他|더보기
Milestones to calendar (.ics)|Hitos al calendario (.ics)|Jalons vers l'agenda (.ics)|Meilensteine in den Kalender (.ics)|Marcos para o calendário (.ics)|Milestone nel calendario (.ics)|Kamienie milowe do kalendarza (.ics)|Kilometre taşları takvime (.ics)|المعالم إلى التقويم (.ics)|माइलस्टोन कैलेंडर में (.ics)|里程碑导出到日历 (.ics)|マイルストーンをカレンダーへ (.ics)|마일스톤을 캘린더로 (.ics)
Save file (.schedule.json)|Guardar archivo (.schedule.json)|Enregistrer (.schedule.json)|Datei speichern (.schedule.json)|Salvar arquivo (.schedule.json)|Salva file (.schedule.json)|Zapisz plik (.schedule.json)|Dosyayı kaydet (.schedule.json)|حفظ الملف (.schedule.json)|फ़ाइल सहेजें (.schedule.json)|保存文件 (.schedule.json)|ファイルを保存 (.schedule.json)|파일 저장 (.schedule.json)
Print this view|Imprimir esta vista|Imprimer cette vue|Ansicht drucken|Imprimir esta vista|Stampa questa vista|Drukuj ten widok|Bu görünümü yazdır|طباعة هذا العرض|यह दृश्य प्रिंट करें|打印此视图|この画面を印刷|이 화면 인쇄
Project settings|Ajustes del proyecto|Réglages du projet|Projekteinstellungen|Configurações do projeto|Impostazioni progetto|Ustawienia projektu|Proje ayarları|إعدادات المشروع|परियोजना सेटिंग|项目设置|プロジェクト設定|프로젝트 설정
Move data date|Mover fecha de corte|Changer la date de pointage|Stichtag ändern|Mover data de status|Sposta data di stato|Zmień datę stanu|Durum tarihini değiştir|تغيير تاريخ البيانات|डेटा तिथि बदलें|调整数据日期|基準日を変更|기준일 변경
Set baseline|Fijar línea base|Définir la référence|Basisplan setzen|Definir linha de base|Imposta baseline|Ustal plan bazowy|Temel plan belirle|تعيين خط الأساس|बेसलाइन सेट करें|设置基准|ベースライン設定|기준 계획 설정
Repeat work by location|Repetir trabajo por ubicación|Répéter par zone|Arbeiten je Bereich wiederholen|Repetir trabalho por local|Ripeti lavori per zona|Powtórz prace według lokalizacji|İşi mahallere göre tekrarla|تكرار العمل حسب الموقع|स्थान के अनुसार कार्य दोहराएँ|按部位重复工作|場所ごとに作業を繰り返す|위치별 작업 반복
History|Historial|Historique|Verlauf|Histórico|Cronologia|Historia|Geçmiş|السجل|इतिहास|历史记录|履歴|기록
Undo|Deshacer|Annuler l'action|Rückgängig|Desfazer|Annulla modifica|Cofnij|Geri al|تراجع|पूर्ववत करें|撤销|元に戻す|실행 취소
New schedule|Programa nuevo|Nouveau planning|Neuer Terminplan|Novo cronograma|Nuovo programma|Nowy harmonogram|Yeni program|جدول جديد|नया शेड्यूल|新建计划|新しい工程表|새 공정표
Connect AI|Conectar IA|Connecter une IA|KI verbinden|Conectar IA|Collega IA|Połącz AI|Yapay zekâ bağla|ربط الذكاء الاصطناعي|AI जोड़ें|连接 AI|AIを接続|AI 연결
Language|Idioma|Langue|Sprache|Idioma|Lingua|Język|Dil|اللغة|भाषा|语言|言語|언어
Drop to open|Suelte para abrir|Déposez pour ouvrir|Zum Öffnen ablegen|Solte para abrir|Rilascia per aprire|Upuść, aby otworzyć|Açmak için bırakın|أفلت للفتح|खोलने के लिए छोड़ें|拖放以打开|ドロップして開く|놓아서 열기
Open a schedule and see what is driving the finish.|Abra un programa y vea qué determina la fecha final.|Ouvrez un planning et voyez ce qui détermine la fin.|Terminplan öffnen und sehen, was das Ende bestimmt.|Abra um cronograma e veja o que define o término.|Apri un programma e scopri cosa determina la fine.|Otwórz harmonogram i zobacz, co wyznacza koniec.|Bir program açın, bitişi neyin belirlediğini görün.|افتح جدولاً واعرف ما الذي يحدد تاريخ الانتهاء.|शेड्यूल खोलें और देखें कि समाप्ति किस पर निर्भर है।|打开计划，看清是什么决定了完工日期。|工程表を開いて、完成日を決めている作業を確認。|공정표를 열고 준공일을 결정하는 작업을 확인하세요.
Primavera P6, Microsoft Project, Excel or CSV. The file is read here in your browser and goes nowhere else.|Primavera P6, Microsoft Project, Excel o CSV. El archivo se lee en su navegador y no va a ningún otro sitio.|Primavera P6, Microsoft Project, Excel ou CSV. Le fichier est lu dans votre navigateur et n'en sort pas.|Primavera P6, Microsoft Project, Excel oder CSV. Die Datei wird nur in Ihrem Browser gelesen.|Primavera P6, Microsoft Project, Excel ou CSV. O arquivo é lido no navegador e não vai a nenhum outro lugar.|Primavera P6, Microsoft Project, Excel o CSV. Il file viene letto nel browser e non va altrove.|Primavera P6, Microsoft Project, Excel lub CSV. Plik jest czytany w przeglądarce i nigdzie nie trafia.|Primavera P6, Microsoft Project, Excel veya CSV. Dosya tarayıcınızda okunur, başka yere gitmez.|بريمافيرا P6 أو مايكروسوفت بروجكت أو إكسل أو CSV. يُقرأ الملف في متصفحك ولا يُرسل إلى أي مكان.|Primavera P6, Microsoft Project, Excel या CSV। फ़ाइल आपके ब्राउज़र में ही पढ़ी जाती है, कहीं और नहीं जाती।|支持 Primavera P6、Microsoft Project、Excel 或 CSV。文件只在您的浏览器中读取，不会上传。|Primavera P6、Microsoft Project、Excel、CSV。ファイルはブラウザ内で読み込まれ、外部には送信されません。|Primavera P6, Microsoft Project, Excel, CSV. 파일은 브라우저에서만 읽으며 외부로 전송되지 않습니다.
See an example|Ver un ejemplo|Voir un exemple|Beispiel ansehen|Ver um exemplo|Vedi un esempio|Zobacz przykład|Örnek gör|عرض مثال|उदाहरण देखें|查看示例|例を見る|예시 보기
Or start a new one|O empiece uno nuevo|Ou créez-en un|Oder neu beginnen|Ou comece um novo|O iniziane uno nuovo|Albo zacznij nowy|Ya da yenisini başlatın|أو ابدأ جدولاً جديداً|या नया शुरू करें|或新建一个|新しく作る|새로 만들기
Start date|Fecha de inicio|Date de début|Startdatum|Data de início|Data di inizio|Data rozpoczęcia|Başlangıç tarihi|تاريخ البدء|आरंभ तिथि|开始日期|開始日|시작일
Office fit-out|Acondicionamiento de oficinas|Aménagement de bureaux|Büroausbau|Reforma de escritório|Allestimento uffici|Wykończenie biura|Ofis iç mekân işleri|تجهيز مكاتب|कार्यालय फ़िट-आउट|办公室装修|オフィス内装|사무실 인테리어
Two-story commercial building|Edificio comercial de dos plantas|Bâtiment commercial à deux niveaux|Zweigeschossiges Gewerbegebäude|Edifício comercial de dois andares|Edificio commerciale a due piani|Dwukondygnacyjny budynek usługowy|İki katlı ticari bina|مبنى تجاري من طابقين|दो मंज़िला व्यावसायिक भवन|两层商业楼|2階建て商業ビル|2층 상업용 건물
Apartments, five floors|Viviendas, cinco plantas|Logements, cinq étages|Wohnungen, fünf Geschosse|Apartamentos, cinco andares|Appartamenti, cinque piani|Mieszkania, pięć kondygnacji|Konut, beş kat|شقق، خمسة طوابق|अपार्टमेंट, पाँच मंज़िल|五层公寓|集合住宅5階建て|5층 공동주택
House|Casa|Maison|Einfamilienhaus|Casa|Casa|Dom|Ev|منزل|मकान|住宅|戸建住宅|단독주택
Blank|En blanco|Vide|Leer|Em branco|Vuoto|Pusty|Boş|فارغ|रिक्त|空白|空白|빈 공정표
From nothing|Desde cero|À partir de rien|Von Grund auf|Do zero|Da zero|Od zera|Sıfırdan|من الصفر|शून्य से|从零开始|ゼロから|처음부터
Paste a list or use AI|Pegar una lista o usar IA|Coller une liste ou utiliser une IA|Liste einfügen oder KI nutzen|Colar uma lista ou usar IA|Incolla un elenco o usa l'IA|Wklej listę lub użyj AI|Liste yapıştır veya yapay zekâ kullan|لصق قائمة أو استخدام الذكاء الاصطناعي|सूची चिपकाएँ या AI का उपयोग करें|粘贴列表或使用 AI|リストを貼り付け、またはAIで作成|목록 붙여넣기 또는 AI 사용
Your schedules|Sus programas|Vos plannings|Ihre Terminpläne|Seus cronogramas|I tuoi programmi|Twoje harmonogramy|Programlarınız|جداولك|आपके शेड्यूल|您的计划|保存した工程表|내 공정표
Remove|Quitar|Supprimer|Entfernen|Remover|Rimuovi|Usuń|Kaldır|إزالة|हटाएँ|删除|削除|삭제
Removed|Quitado|Supprimé|Entfernt|Removido|Rimosso|Usunięto|Kaldırıldı|تمت الإزالة|हटाया गया|已删除|削除しました|삭제됨
Finish|Fin|Fin|Ende|Término|Fine|Koniec|Bitiş|الانتهاء|समाप्ति|完成|完了|완료일
Start|Inicio|Début|Beginn|Início|Inizio|Początek|Başlangıç|البدء|आरंभ|开始|開始|시작
Against contract|Frente al contrato|Par rapport au contrat|Gegenüber Vertrag|Em relação ao contrato|Rispetto al contratto|Względem umowy|Sözleşmeye göre|مقابل العقد|अनुबंध की तुलना में|对比合同|契約比|계약 대비
Against baseline|Frente a la línea base|Par rapport à la référence|Gegenüber Basisplan|Em relação à linha de base|Rispetto alla baseline|Względem planu bazowego|Temel plana göre|مقابل خط الأساس|बेसलाइन की तुलना में|对比基准|ベースライン比|기준 계획 대비
Complete|Completado|Achevé|Fertig|Concluído|Completato|Ukończono|Tamamlanan|مكتمل|पूर्ण|已完成|完了率|완료
Critical|Crítico|Critique|Kritisch|Crítico|Critico|Krytyczne|Kritik|حرج|क्रिटिकल|关键|クリティカル|주공정
Data date|Fecha de corte|Date de pointage|Stichtag|Data de status|Data di stato|Data stanu|Durum tarihi|تاريخ البيانات|डेटा तिथि|数据日期|基準日|기준일
All|Todo|Tout|Alle|Tudo|Tutto|Wszystkie|Tümü|الكل|सभी|全部|すべて|전체
Float 10 or less|Holgura 10 o menos|Marge de 10 ou moins|Puffer 10 oder weniger|Folga 10 ou menos|Margine 10 o meno|Zapas 10 lub mniej|Bolluk 10 veya az|سماح 10 أو أقل|फ़्लोट 10 या कम|总时差≤10|余裕10日以下|여유 10일 이하
In progress|En curso|En cours|In Arbeit|Em andamento|In corso|W toku|Devam eden|قيد التنفيذ|प्रगति पर|进行中|進行中|진행 중
Days|Días|Jours|Tage|Dias|Giorni|Dni|Gün|أيام|दिन|天|日|일
Weeks|Semanas|Semaines|Wochen|Semanas|Settimane|Tygodnie|Hafta|أسابيع|सप्ताह|周|週|주
Months|Meses|Mois|Monate|Meses|Mesi|Miesiące|Ay|أشهر|माह|月|月|월
Find|Buscar|Rechercher|Suchen|Buscar|Cerca|Szukaj|Bul|بحث|खोजें|查找|検索|찾기
Add work: Hang drywall, 5d, after A1060|Añadir trabajo: Placa de yeso, 5d, after A1060|Ajouter : Pose des cloisons, 5d, after A1060|Arbeit hinzufügen: Trockenbau, 5d, after A1060|Adicionar: Drywall, 5d, after A1060|Aggiungi: Cartongesso, 5d, after A1060|Dodaj pracę: Płyty g-k, 5d, after A1060|İş ekle: Alçıpan, 5d, after A1060|إضافة عمل: ألواح جبس, 5d, after A1060|कार्य जोड़ें: ड्राईवॉल, 5d, after A1060|添加工作：石膏板, 5d, after A1060|作業を追加: ボード張り, 5d, after A1060|작업 추가: 석고보드, 5d, after A1060
ID|ID|ID|ID|ID|ID|ID|ID|المعرف|ID|编号|ID|ID
Activity|Actividad|Tâche|Vorgang|Atividade|Attività|Zadanie|Faaliyet|النشاط|गतिविधि|作业|作業|작업
Float|Holgura|Marge|Puffer|Folga|Margine|Zapas|Bolluk|السماح|फ़्लोट|总时差|余裕|여유
Not critical|No crítico|Non critique|Nicht kritisch|Não crítico|Non critico|Niekrytyczne|Kritik değil|غير حرج|गैर-क्रिटिकल|非关键|非クリティカル|비주공정
Done|Hecho|Fait|Erledigt|Feito|Fatto|Zrobione|Bitti|تم|हो गया|已完成|完了|완료
Baseline|Línea base|Référence|Basisplan|Linha de base|Baseline|Plan bazowy|Temel plan|خط الأساس|बेसलाइन|基准|ベースライン|기준 계획
Dotted line: float|Línea de puntos: holgura|Pointillé : marge|Gepunktet: Puffer|Linha pontilhada: folga|Punteggiata: margine|Linia kropkowana: zapas|Noktalı çizgi: bolluk|الخط المنقط: السماح|बिंदीदार रेखा: फ़्लोट|点线：总时差|点線: 余裕|점선: 여유
Dashed red line: contract finish|Línea roja discontinua: fin de contrato|Tirets rouges : fin contractuelle|Rot gestrichelt: Vertragsende|Tracejado vermelho: término contratual|Tratteggio rosso: fine contrattuale|Czerwona przerywana: koniec umowny|Kesik kırmızı: sözleşme bitişi|الخط الأحمر المتقطع: نهاية العقد|लाल टूटी रेखा: अनुबंध समाप्ति|红色虚线：合同完工|赤い破線: 契約完了日|빨간 파선: 계약 준공일
Close|Cerrar|Fermer|Schließen|Fechar|Chiudi|Zamknij|Kapat|إغلاق|बंद करें|关闭|閉じる|닫기
Cancel|Cancelar|Annuler|Abbrechen|Cancelar|Annulla|Anuluj|İptal|إلغاء|रद्द करें|取消|キャンセル|취소
Save|Guardar|Enregistrer|Speichern|Salvar|Salva|Zapisz|Kaydet|حفظ|सहेजें|保存|保存|저장
Print|Imprimir|Imprimer|Drucken|Imprimir|Stampa|Drukuj|Yazdır|طباعة|प्रिंट|打印|印刷|인쇄
Copy|Copiar|Copier|Kopieren|Copiar|Copia|Kopiuj|Kopyala|نسخ|कॉपी|复制|コピー|복사
Copied|Copiado|Copié|Kopiert|Copiado|Copiato|Skopiowano|Kopyalandı|تم النسخ|कॉपी हो गया|已复制|コピーしました|복사됨
Copy summary|Copiar resumen|Copier le résumé|Zusammenfassung kopieren|Copiar resumo|Copia riepilogo|Kopiuj podsumowanie|Özeti kopyala|نسخ الملخص|सारांश कॉपी करें|复制摘要|概要をコピー|요약 복사
Name|Nombre|Nom|Name|Nome|Nome|Nazwa|Ad|الاسم|नाम|名称|名称|이름
Duration (days)|Duración (días)|Durée (jours)|Dauer (Tage)|Duração (dias)|Durata (giorni)|Czas trwania (dni)|Süre (gün)|المدة (أيام)|अवधि (दिन)|工期（天）|期間（日）|기간(일)
Trade|Oficio|Corps d'état|Gewerk|Especialidade|Impresa|Branża|Ekip|التخصص|ट्रेड|专业|職種|공종
Follows|Sigue a|Suit|Folgt auf|Vem depois de|Segue|Następuje po|Öncülü|يلي|इसके बाद|前置作业|先行作業|선행 작업
Followed by|Seguida por|Suivie de|Gefolgt von|Seguida por|Seguita da|Następnie|Ardılı|يتبعه|इसके आगे|后续作业|後続作業|후행 작업
Calendar|Calendario|Calendrier|Kalender|Calendário|Calendario|Kalendarz|Takvim|التقويم|कैलेंडर|日历|カレンダー|달력
Fixed date|Fecha fija|Date imposée|Fester Termin|Data fixa|Data fissa|Data narzucona|Sabit tarih|تاريخ ثابت|निश्चित तिथि|限定日期|指定日|지정일
None: follow the logic|Ninguna: seguir la lógica|Aucune : suivre la logique|Keiner: der Logik folgen|Nenhuma: seguir a lógica|Nessuna: segui la logica|Brak: według logiki|Yok: mantığı izle|لا شيء: اتبع المنطق|कोई नहीं: तर्क के अनुसार|无：按逻辑关系|なし: 論理に従う|없음: 논리에 따름
Nothing|Nada|Rien|Nichts|Nada|Niente|Nic|Hiçbiri|لا شيء|कुछ नहीं|无|なし|없음
Work out from a quantity|Calcular a partir de una cantidad|Calculer à partir d'une quantité|Aus einer Menge berechnen|Calcular a partir da quantidade|Calcola da una quantità|Oblicz z ilości|Miktardan hesapla|الحساب من الكمية|मात्रा से निकालें|按工程量计算|数量から計算|물량으로 계산
Actual start|Inicio real|Début réel|Ist-Beginn|Início real|Inizio effettivo|Rzeczywisty początek|Gerçek başlangıç|البدء الفعلي|वास्तविक आरंभ|实际开始|実績開始|실제 시작
Actual finish|Fin real|Fin réelle|Ist-Ende|Término real|Fine effettiva|Rzeczywisty koniec|Gerçek bitiş|الانتهاء الفعلي|वास्तविक समाप्ति|实际完成|実績完了|실제 완료
Days left|Días restantes|Jours restants|Resttage|Dias restantes|Giorni rimanenti|Pozostało dni|Kalan gün|الأيام المتبقية|शेष दिन|剩余天数|残日数|남은 일수
Percent|Porcentaje|Pourcentage|Prozent|Percentual|Percentuale|Procent|Yüzde|النسبة|प्रतिशत|百分比|進捗率|진척률
Why these dates|Por qué estas fechas|Pourquoi ces dates|Warum diese Termine|Por que estas datas|Perché queste date|Dlaczego te daty|Neden bu tarihler|لماذا هذه التواريخ|ये तिथियाँ क्यों|日期由来|この日付の理由|이 날짜의 이유
This activity|Esta actividad|Cette tâche|Dieser Vorgang|Esta atividade|Questa attività|To zadanie|Bu faaliyet|هذا النشاط|यह गतिविधि|本作业|この作業|이 작업
Notes|Notas|Notes|Notizen|Notas|Note|Notatki|Notlar|ملاحظات|टिप्पणियाँ|备注|メモ|메모
Test a delay here|Probar un retraso aquí|Tester un retard ici|Verzug hier testen|Testar um atraso aqui|Prova un ritardo qui|Sprawdź opóźnienie tutaj|Burada gecikme dene|اختبار تأخير هنا|यहाँ विलंब जाँचें|在此测试延误|ここで遅延を試す|여기서 지연 시험
Add a roadblock|Añadir un obstáculo|Ajouter un blocage|Hindernis hinzufügen|Adicionar impedimento|Aggiungi un ostacolo|Dodaj przeszkodę|Engel ekle|إضافة عائق|बाधा जोड़ें|添加障碍|障害を追加|장애 요인 추가
Weekly plan|Plan semanal|Plan hebdomadaire|Wochenplan|Plano semanal|Piano settimanale|Plan tygodniowy|Haftalık plan|الخطة الأسبوعية|साप्ताहिक योजना|周计划|週間計画|주간 계획
Roadblocks|Obstáculos|Blocages|Hindernisse|Impedimentos|Ostacoli|Przeszkody|Engeller|العوائق|बाधाएँ|障碍|障害|장애 요인
{n} weeks|{0} semanas|{0} semaines|{0} Wochen|{0} semanas|{0} settimane|{0} tyg.|{0} hafta|{0} أسابيع|{0} सप्ताह|{0} 周|{0}週|{0}주
By date|Por fecha|Par date|Nach Datum|Por data|Per data|Według daty|Tarihe göre|حسب التاريخ|तिथि अनुसार|按日期|日付順|날짜별
By trade|Por oficio|Par corps d'état|Nach Gewerk|Por especialidade|Per impresa|Według branży|Ekibe göre|حسب التخصص|ट्रेड अनुसार|按专业|職種別|공종별
By week|Por semana|Par semaine|Nach Woche|Por semana|Per settimana|Według tygodnia|Haftaya göre|حسب الأسبوع|सप्ताह अनुसार|按周|週別|주별
Work|Trabajo|Travaux|Arbeit|Trabalho|Lavoro|Praca|İş|العمل|कार्य|工作|作業|작업
Earlier|Anterior|Avant|Früher|Anterior|Precedente|Wcześniej|Önceki|السابق|पहले का|较早|以前|이전
Later|Posterior|Après|Später|Posterior|Successivo|Później|Sonraki|اللاحق|बाद का|较晚|以後|이후
Promised for the week of {0}|Comprometido para la semana del {0}|Engagements de la semaine du {0}|Zugesagt für die Woche ab {0}|Compromissos da semana de {0}|Impegni per la settimana del {0}|Zobowiązania na tydzień od {0}|{0} haftası için söz verilenler|التزامات أسبوع {0}|{0} के सप्ताह के वादे|{0} 当周承诺|{0}の週の約束|{0} 주 약속 작업
Missed because…|No se cumplió por…|Manqué à cause de…|Nicht erreicht wegen…|Não cumprido por…|Mancato a causa di…|Niewykonane, bo…|Yapılamadı çünkü…|لم يتم بسبب…|न होने का कारण…|未完成原因…|未達の理由…|미달성 사유…
Planned that week, not promised|Previsto esa semana, sin compromiso|Prévu cette semaine, non engagé|Geplant, aber nicht zugesagt|Previsto na semana, sem compromisso|Previsto, non promesso|Zaplanowane, bez zobowiązania|O hafta planlı, söz verilmemiş|مخطط دون التزام|नियोजित, पर वादा नहीं|当周已计划，未承诺|予定あり、未約束|계획됨, 미약속
Promise|Comprometer|Engager|Zusagen|Comprometer|Prometti|Zobowiąż|Söz ver|التزام|वादा करें|承诺|約束する|약속
Promise all {n} that are clear|Comprometer las {0} sin obstáculos|Engager les {0} sans blocage|Alle {0} ohne Hindernis zusagen|Comprometer as {0} liberadas|Prometti le {0} senza ostacoli|Zobowiąż wszystkie bez przeszkód ({0})|Engelsiz {0} işe söz ver|الالتزام بـ {0} دون عوائق|बाधा-रहित {0} का वादा करें|承诺全部 {0} 项无障碍工作|障害のない{0}件を約束|장애 없는 {0}건 모두 약속
of promises kept, {n} of {n} (percent plan complete)|de compromisos cumplidos, {0} de {1} (PPC)|d'engagements tenus, {0} sur {1} (PPC)|der Zusagen eingehalten, {0} von {1} (PPC)|dos compromissos cumpridos, {0} de {1} (PPC)|di impegni mantenuti, {0} su {1} (PPC)|dotrzymanych zobowiązań, {0} z {1} (PPC)|sözler tutuldu, {0}/{1} (PPC)|من الالتزامات تحققت، {0} من {1} (PPC)|वादे पूरे हुए, {1} में से {0} (PPC)|承诺兑现，{0}/{1} (PPC)|約束達成、{0}/{1}件 (PPC)|약속 이행, {0}/{1} (PPC)
Why work was missed|Por qué no se cumplió|Causes de non-réalisation|Gründe für Nichterfüllung|Por que não foi cumprido|Perché non è stato fatto|Przyczyny niewykonania|Neden yapılamadı|أسباب عدم الإنجاز|कार्य क्यों छूटा|未完成原因|未達の理由|미달성 사유
Reason|Motivo|Cause|Grund|Motivo|Motivo|Przyczyna|Neden|السبب|कारण|原因|理由|사유
Kept|Cumplidos|Tenus|Eingehalten|Cumpridos|Mantenuti|Dotrzymane|Tutulan|المحقق|पूरे|兑现|達成|이행
Week of|Semana del|Semaine du|Woche ab|Semana de|Settimana del|Tydzień od|Hafta|أسبوع|सप्ताह|周|週|주
Earlier work not finished|Trabajo previo sin terminar|Travaux précédents non finis|Vorleistung nicht fertig|Trabalho anterior não concluído|Lavori precedenti non finiti|Poprzednie prace nieskończone|Önceki iş bitmedi|العمل السابق لم ينته|पिछला कार्य अधूरा|前置工作未完成|先行作業が未完了|선행 작업 미완료
Materials|Materiales|Matériaux|Material|Materiais|Materiali|Materiały|Malzeme|المواد|सामग्री|材料|材料|자재
Labor|Mano de obra|Main-d'œuvre|Personal|Mão de obra|Manodopera|Robocizna|İşçilik|العمالة|श्रमिक|人工|労務|인력
Equipment|Equipos|Matériel|Geräte|Equipamentos|Attrezzature|Sprzęt|Ekipman|المعدات|उपकरण|设备|機械|장비
Design or RFI|Diseño o RFI|Études ou RFI|Planung oder Rückfrage|Projeto ou RFI|Progetto o RFI|Projekt lub zapytanie|Tasarım veya RFI|التصميم أو طلب معلومات|डिज़ाइन या RFI|设计或 RFI|設計・質疑|설계 또는 RFI
Inspection or permit|Inspección o permiso|Contrôle ou permis|Abnahme oder Genehmigung|Inspeção ou licença|Ispezione o permesso|Odbiór lub pozwolenie|Denetim veya izin|التفتيش أو التصريح|निरीक्षण या अनुमति|验收或许可|検査・許可|검사 또는 허가
Owner decision|Decisión del propietario|Décision du maître d'ouvrage|Entscheidung des Bauherrn|Decisão do proprietário|Decisione del committente|Decyzja inwestora|İşveren kararı|قرار المالك|मालिक का निर्णय|业主决定|発注者の決定|발주자 결정
Weather|Clima|Météo|Wetter|Clima|Meteo|Pogoda|Hava|الطقس|मौसम|天气|天候|날씨
Scope change|Cambio de alcance|Modification du périmètre|Leistungsänderung|Mudança de escopo|Variante|Zmiana zakresu|Kapsam değişikliği|تغيير النطاق|कार्य-क्षेत्र परिवर्तन|范围变更|範囲の変更|범위 변경
Took longer than planned|Tardó más de lo previsto|Plus long que prévu|Dauerte länger als geplant|Levou mais que o previsto|Durato più del previsto|Trwało dłużej niż plan|Planlanandan uzun sürdü|استغرق أطول من المخطط|नियोजित से अधिक समय|耗时超出计划|予定より長引いた|계획보다 오래 걸림
Other|Otro|Autre|Sonstiges|Outro|Altro|Inne|Diğer|أخرى|अन्य|其他|その他|기타
What is in the way|Qué lo impide|Ce qui bloque|Was im Weg steht|O que impede|Cosa blocca|Co przeszkadza|Engel nedir|ما العائق|क्या बाधा है|障碍内容|何が障害か|장애 내용
Owner|Responsable|Responsable|Zuständig|Responsável|Responsabile|Odpowiedzialny|Sorumlu|المسؤول|ज़िम्मेदार|负责人|担当|담당
Needed by|Necesario para|Nécessaire le|Benötigt bis|Necessário até|Necessario entro|Potrzebne do|Gerekli tarih|مطلوب بحلول|कब तक|需要日期|必要期日|필요 기한
Holds up|Detiene|Bloque|Hält auf|Bloqueia|Blocca|Wstrzymuje|Durdurduğu iş|يعطل|रोकता है|影响作业|止まる作業|지연 대상
Add roadblock|Añadir obstáculo|Ajouter le blocage|Hindernis hinzufügen|Adicionar impedimento|Aggiungi ostacolo|Dodaj przeszkodę|Engel ekle|إضافة العائق|बाधा जोड़ें|添加障碍|障害を追加|장애 요인 추가
Clear|Resolver|Lever|Erledigen|Resolver|Risolvi|Usuń przeszkodę|Kaldır|حل|हल करें|解除|解消|해소
Roadblock: {0}|Obstáculo: {0}|Blocage : {0}|Hindernis: {0}|Impedimento: {0}|Ostacolo: {0}|Przeszkoda: {0}|Engel: {0}|عائق: {0}|बाधा: {0}|障碍：{0}|障害: {0}|장애: {0}
After {0}|Después de {0}|Après {0}|Nach {0}|Depois de {0}|Dopo {0}|Po {0}|{0} sonrası|بعد {0}|{0} के बाद|在 {0} 之后|{0}の後|{0} 이후
All trades|Todos los oficios|Tous les corps d'état|Alle Gewerke|Todas as especialidades|Tutte le imprese|Wszystkie branże|Tüm ekipler|كل التخصصات|सभी ट्रेड|所有专业|全職種|모든 공종
No locations yet|Aún no hay ubicaciones|Pas encore de zones|Noch keine Bereiche|Ainda sem locais|Ancora nessuna zona|Brak lokalizacji|Henüz mahal yok|لا مواقع بعد|अभी कोई स्थान नहीं|尚无部位|場所はまだありません|위치 없음
Location|Ubicación|Zone|Bereich|Local|Zona|Lokalizacja|Mahal|الموقع|स्थान|部位|場所|위치
Overlaps|Se solapa con|Chevauche|Überschneidet|Sobrepõe|Si sovrappone a|Nakłada się na|Çakıştığı iş|يتداخل مع|ओवरलैप|重叠作业|重複|겹치는 작업
Save this update|Guardar esta actualización|Enregistrer cette mise à jour|Diesen Stand sichern|Salvar esta atualização|Salva questo aggiornamento|Zapisz tę aktualizację|Bu güncellemeyi kaydet|حفظ هذا التحديث|यह अपडेट सहेजें|保存本次更新|この更新を保存|이 업데이트 저장
Started on time|Iniciado a tiempo|Commencé à l'heure|Pünktlich begonnen|Iniciado no prazo|Iniziato in tempo|Rozpoczęto w terminie|Zamanında başlayan|بدأ في الموعد|समय पर शुरू|按时开始|予定どおり開始|제때 시작
Finished on time|Terminado a tiempo|Terminé à l'heure|Pünktlich fertig|Concluído no prazo|Finito in tempo|Ukończono w terminie|Zamanında biten|انتهى في الموعد|समय पर पूर्ण|按时完成|予定どおり完了|제때 완료
Time taken|Tiempo empleado|Temps passé|Benötigte Zeit|Tempo gasto|Tempo impiegato|Zużyty czas|Harcanan süre|الوقت المستغرق|लगा समय|实际用时|所要時間|소요 시간
of planned days|de los días previstos|des jours prévus|der geplanten Tage|dos dias previstos|dei giorni previsti|planowanych dni|planlanan güne göre|من الأيام المخططة|नियोजित दिनों का|占计划天数|計画日数比|계획 일수 대비
Finish at that pace|Fin a ese ritmo|Fin à ce rythme|Ende bei diesem Tempo|Término nesse ritmo|Fine a questo ritmo|Koniec w tym tempie|Bu hızla bitiş|الانتهاء بهذا المعدل|इस गति से समाप्ति|按此速度完工|このペースでの完了|현 속도 기준 완료
{n} of {n} due|{0} de {1} previstos|{0} sur {1} prévues|{0} von {1} fällig|{0} de {1} previstas|{0} su {1} previste|{0} z {1} wymaganych|{1} işten {0}|{0} من {1} مستحقة|{1} में से {0} देय|应计 {1} 中的 {0}|予定{1}件中{0}件|예정 {1}건 중 {0}건
{n} of {n}|{0} de {1}|{0} sur {1}|{0} von {1}|{0} de {1}|{0} su {1}|{0} z {1}|{0}/{1}|{0} من {1}|{1} में से {0}|{0}/{1}|{0}/{1}|{0}/{1}
of {n} left|de {0} restantes|sur {0} restantes|von {0} offen|de {0} restantes|su {0} rimanenti|z {0} pozostałych|kalan {0} içinde|من {0} متبقية|शेष {0} में से|剩余 {0} 项中|残り{0}件中|남은 {0}건 중
Where the days went|Dónde se perdieron los días|Où sont passés les jours|Wo die Tage geblieben sind|Para onde foram os dias|Dove sono finiti i giorni|Gdzie uciekły dni|Günler nereye gitti|أين ذهبت الأيام|दिन कहाँ गए|天数损失在哪里|日数はどこで失われたか|일수가 손실된 곳
Before starting|Antes de empezar|Avant de commencer|Vor Beginn|Antes de iniciar|Prima di iniziare|Przed rozpoczęciem|Başlamadan önce|قبل البدء|शुरू होने से पहले|开始前|開始前|시작 전
While working|Durante el trabajo|Pendant les travaux|Während der Arbeit|Durante o trabalho|Durante i lavori|W trakcie prac|Çalışırken|أثناء العمل|कार्य के दौरान|施工期间|作業中|작업 중
Finish date, update by update|Fecha final en cada actualización|Date de fin, mise à jour par mise à jour|Endtermin je Stand|Data de término a cada atualização|Data di fine per aggiornamento|Data końca w kolejnych aktualizacjach|Güncellemelere göre bitiş|تاريخ الانتهاء لكل تحديث|हर अपडेट में समाप्ति तिथि|各次更新的完工日期|更新ごとの完了日|업데이트별 완료일
Moved|Movimiento|Décalage|Verschiebung|Mudança|Spostamento|Przesunięcie|Kayma|التغير|बदलाव|变动|変動|변동
From the work|Por la obra|Dû aux travaux|Aus der Ausführung|Pela obra|Dai lavori|Z robót|İşten kaynaklı|من العمل|कार्य से|来自施工|作業による|시공 요인
From edits|Por ediciones|Dû aux modifications|Aus Planänderungen|Por edições|Dalle modifiche|Z edycji|Düzenlemeden kaynaklı|من التعديلات|संपादन से|来自计划修改|編集による|편집 요인
No change|Sin cambios|Aucun changement|Keine Änderung|Sem mudança|Nessuna variazione|Bez zmian|Değişiklik yok|لا تغيير|कोई बदलाव नहीं|无变化|変化なし|변화 없음
Now|Ahora|Maintenant|Jetzt|Agora|Adesso|Teraz|Şimdi|الآن|अभी|当前|現在|현재
Average float|Holgura media|Marge moyenne|Mittlerer Puffer|Folga média|Margine medio|Średni zapas|Ortalama bolluk|متوسط السماح|औसत फ़्लोट|平均总时差|平均余裕|평균 여유
Work done|Trabajo realizado|Travaux réalisés|Geleistete Arbeit|Trabalho realizado|Lavoro svolto|Wykonana praca|Yapılan iş|العمل المنجز|किया गया कार्य|已完成工作|出来高|수행된 작업
Finished|Terminadas|Terminées|Fertig|Concluídas|Finite|Ukończone|Biten|المنتهية|पूर्ण|已完成|完了|완료
Started late|Inicio tardío|Commencé en retard|Spät begonnen|Iniciou atrasado|Iniziato in ritardo|Późny początek|Geç başlayan|بدأ متأخراً|देर से शुरू|延迟开始|開始遅れ|늦게 시작
Days lost while working|Días perdidos trabajando|Jours perdus pendant les travaux|Bei der Arbeit verlorene Tage|Dias perdidos na execução|Giorni persi durante i lavori|Dni stracone w trakcie prac|Çalışırken kaybedilen gün|أيام ضائعة أثناء العمل|कार्य के दौरान खोए दिन|施工中损失天数|作業中の損失日数|작업 중 손실 일수
Late work|Trabajo atrasado|Travaux en retard|Verspätete Arbeiten|Trabalho atrasado|Lavori in ritardo|Opóźnione prace|Geciken işler|العمل المتأخر|विलंबित कार्य|滞后工作|遅れている作業|지연 작업
Lost while working|Perdido trabajando|Perdu en cours|Dabei verloren|Perdido na execução|Perso in corso|Stracone w trakcie|Çalışırken kayıp|الضائع أثناء العمل|कार्य में खोया|施工中损失|作業中の損失|작업 중 손실
Set one now|Fijar una ahora|En définir une|Jetzt setzen|Definir agora|Impostala ora|Ustal teraz|Şimdi belirle|تعيين الآن|अभी सेट करें|立即设置|今すぐ設定|지금 설정
Open earlier versions|Abrir versiones anteriores|Ouvrir des versions précédentes|Frühere Stände öffnen|Abrir versões anteriores|Apri versioni precedenti|Otwórz wcześniejsze wersje|Önceki sürümleri aç|فتح إصدارات سابقة|पिछले संस्करण खोलें|打开早期版本|以前の版を開く|이전 버전 열기
Nothing to compare yet|Aún no hay nada que comparar|Rien à comparer pour l'instant|Noch nichts zu vergleichen|Nada para comparar ainda|Ancora nulla da confrontare|Nie ma jeszcze czego porównać|Karşılaştıracak bir şey yok|لا شيء للمقارنة بعد|अभी तुलना के लिए कुछ नहीं|暂无可对比内容|比較するものがありません|비교할 항목 없음
What moved|Qué se movió|Ce qui a bougé|Was sich verschoben hat|O que mudou|Cosa si è spostato|Co się przesunęło|Neler kaydı|ما الذي تحرك|क्या खिसका|变动的工作|動いた作業|이동한 작업
Later, critical|Posterior, crítico|Après, critique|Später, kritisch|Posterior, crítico|Successivo, critico|Później, krytyczne|Sonraki, kritik|اللاحق، حرج|बाद का, क्रिटिकल|较晚，关键|以後、クリティカル|이후, 주공정
Worth asking about|Conviene preguntar|À vérifier|Nachfragen lohnt sich|Vale perguntar|Da chiarire|Warto zapytać|Sorulmaya değer|يستحق السؤال|पूछने योग्य|值得询问|確認すべき点|확인할 사항
Side by side|Lado a lado|Côte à côte|Gegenüberstellung|Lado a lado|Fianco a fianco|Zestawienie|Yan yana|جنباً إلى جنب|आमने-सामने|并排对比|並べて比較|나란히 비교
Change|Cambio|Écart|Änderung|Mudança|Variazione|Zmiana|Değişim|التغيير|बदलाव|变化|変更|변경
Activities|Actividades|Tâches|Vorgänge|Atividades|Attività|Zadania|Faaliyetler|الأنشطة|गतिविधियाँ|作业数|作業数|작업 수
Now on the critical path|Ahora en la ruta crítica|Désormais sur le chemin critique|Jetzt auf dem kritischen Weg|Agora no caminho crítico|Ora sul percorso critico|Teraz na ścieżce krytycznej|Artık kritik yolda|الآن على المسار الحرج|अब क्रिटिकल पाथ पर|新进入关键路径|新たにクリティカルパス上|새로 주공정에 포함
No longer on it|Ya no está|N'y est plus|Nicht mehr darauf|Não está mais|Non più|Już nie|Artık değil|لم يعد عليه|अब उस पर नहीं|已离开关键路径|外れた作業|주공정에서 제외
Losing float|Perdiendo holgura|Perte de marge|Verliert Puffer|Perdendo folga|Margine in calo|Tracące zapas|Bolluk kaybedenler|يفقد السماح|फ़्लोट घट रहा|时差减少|余裕が減った作業|여유 감소
Float before|Holgura antes|Marge avant|Puffer vorher|Folga antes|Margine prima|Zapas przed|Önceki bolluk|السماح قبل|पहले फ़्लोट|原时差|変更前の余裕|이전 여유
Float after|Holgura después|Marge après|Puffer nachher|Folga depois|Margine dopo|Zapas po|Sonraki bolluk|السماح بعد|बाद में फ़्लोट|现时差|変更後の余裕|이후 여유
Every change|Todos los cambios|Toutes les modifications|Alle Änderungen|Todas as mudanças|Tutte le modifiche|Wszystkie zmiany|Tüm değişiklikler|كل التغييرات|हर बदलाव|全部变更|すべての変更|모든 변경
Nothing was edited.|No se editó nada.|Rien n'a été modifié.|Nichts wurde geändert.|Nada foi editado.|Nessuna modifica.|Nic nie edytowano.|Hiçbir şey düzenlenmedi.|لم يُعدَّل شيء.|कुछ संपादित नहीं हुआ।|没有修改。|編集はありません。|편집 없음.
added|añadidas|ajoutées|hinzugefügt|adicionadas|aggiunte|dodane|eklenen|مضافة|जोड़े गए|新增|追加|추가
removed|quitadas|supprimées|entfernt|removidas|rimosse|usunięte|çıkarılan|محذوفة|हटाए गए|删除|削除|삭제
durations changed|duraciones cambiadas|durées modifiées|Dauern geändert|durações alteradas|durate modificate|zmienione czasy|değişen süre|مدد معدلة|अवधि बदली|工期修改|期間変更|기간 변경
links changed|vínculos cambiados|liens modifiés|Verknüpfungen geändert|vínculos alterados|legami modificati|zmienione relacje|değişen ilişki|روابط معدلة|लिंक बदले|逻辑修改|リンク変更|연결 변경
fixed dates changed|fechas fijas cambiadas|dates imposées modifiées|feste Termine geändert|datas fixas alteradas|date fisse modificate|zmienione daty narzucone|değişen sabit tarih|تواريخ ثابتة معدلة|निश्चित तिथियाँ बदलीं|限定日期修改|指定日変更|지정일 변경
Test a delay|Probar un retraso|Tester un retard|Verzug testen|Testar um atraso|Prova un ritardo|Sprawdź opóźnienie|Gecikme dene|اختبار تأخير|विलंब जाँचें|测试延误|遅延を試す|지연 시험
Finish risk|Riesgo de la fecha final|Risque sur la fin|Terminrisiko|Risco do término|Rischio sulla fine|Ryzyko terminu|Bitiş riski|مخاطر الانتهاء|समाप्ति जोखिम|完工风险|完了日のリスク|준공 위험
What would a delay do to the finish?|¿Qué haría un retraso a la fecha final?|Quel effet un retard aurait-il sur la fin ?|Was macht ein Verzug mit dem Ende?|O que um atraso faria com o término?|Che effetto avrebbe un ritardo sulla fine?|Jak opóźnienie wpłynie na koniec?|Bir gecikme bitişi nasıl etkiler?|ما أثر التأخير على الانتهاء؟|विलंब का समाप्ति पर क्या असर होगा?|延误对完工有何影响？|遅延は完了日にどう影響するか|지연이 준공에 미치는 영향은?
What happened|Qué ocurrió|Ce qui s'est passé|Was passiert ist|O que aconteceu|Cosa è successo|Co się stało|Ne oldu|ماذا حدث|क्या हुआ|发生了什么|何が起きたか|발생 내용
Days lost|Días perdidos|Jours perdus|Verlorene Tage|Dias perdidos|Giorni persi|Stracone dni|Kaybedilen gün|الأيام الضائعة|खोए दिन|损失天数|失われた日数|손실 일수
Work it holds up (IDs)|Trabajo que detiene (ID)|Tâches bloquées (ID)|Aufgehaltene Vorgänge (ID)|Trabalho bloqueado (ID)|Lavori bloccati (ID)|Wstrzymane prace (ID)|Durdurduğu işler (ID)|العمل المعطل (المعرفات)|रुका हुआ कार्य (ID)|受影响作业（编号）|止まる作業 (ID)|지연되는 작업 (ID)
Starting (optional)|Desde (opcional)|À partir du (facultatif)|Ab (optional)|A partir de (opcional)|Dal (facoltativo)|Od (opcjonalnie)|Başlangıç (isteğe bağlı)|بدءاً من (اختياري)|से (वैकल्पिक)|开始于（可选）|開始日（任意）|시작(선택)
Count calendar days|Contar días naturales|Compter en jours calendaires|Kalendertage zählen|Contar dias corridos|Conta giorni di calendario|Licz dni kalendarzowe|Takvim günü say|احتساب الأيام التقويمية|कैलेंडर दिन गिनें|按日历天计算|暦日で数える|달력일로 계산
Test this delay|Probar este retraso|Tester ce retard|Diesen Verzug testen|Testar este atraso|Prova questo ritardo|Sprawdź to opóźnienie|Bu gecikmeyi dene|اختبار هذا التأخير|यह विलंब जाँचें|测试此延误|この遅延を試す|이 지연 시험
Add to the schedule|Añadir al programa|Ajouter au planning|Zum Terminplan hinzufügen|Adicionar ao cronograma|Aggiungi al programma|Dodaj do harmonogramu|Programa ekle|إضافة إلى الجدول|शेड्यूल में जोड़ें|加入计划|工程表に追加|공정표에 추가
Days later|Días después|Jours de retard|Tage später|Dias depois|Giorni dopo|Dni później|Gün gecikme|أيام التأخر|दिन बाद|推迟天数|遅れ日数|지연 일수
How likely is the finish date?|¿Qué probabilidad tiene la fecha final?|Quelle est la probabilité de la date de fin ?|Wie wahrscheinlich ist der Endtermin?|Qual a probabilidade da data de término?|Quanto è probabile la data di fine?|Jak prawdopodobna jest data końca?|Bitiş tarihi ne kadar olası?|ما احتمال تاريخ الانتهاء؟|समाप्ति तिथि कितनी संभावित है?|按期完工的可能性有多大？|完了日の確からしさは|완료일 달성 가능성은?
Best case, % of plan|Mejor caso, % del plan|Meilleur cas, % du plan|Bester Fall, % vom Plan|Melhor caso, % do plano|Caso migliore, % del piano|Najlepszy przypadek, % planu|En iyi durum, plan %|أفضل حالة، % من الخطة|सर्वोत्तम स्थिति, योजना का %|最好情况，计划的 %|最良の場合、計画比%|최선, 계획 대비 %
Worst case, % of plan|Peor caso, % del plan|Pire cas, % du plan|Schlechtester Fall, % vom Plan|Pior caso, % do plano|Caso peggiore, % del piano|Najgorszy przypadek, % planu|En kötü durum, plan %|أسوأ حالة، % من الخطة|सबसे ख़राब स्थिति, योजना का %|最坏情况，计划的 %|最悪の場合、計画比%|최악, 계획 대비 %
Shared within a trade, %|Compartido en un oficio, %|Commun à un corps d'état, %|Im Gewerk gemeinsam, %|Comum à especialidade, %|Comune all'impresa, %|Wspólne w branży, %|Ekip içinde ortak, %|مشترك ضمن التخصص، %|ट्रेड में साझा, %|同专业相关性，%|職種内の共通分、%|공종 내 공통, %
Run|Calcular|Lancer|Berechnen|Calcular|Calcola|Oblicz|Çalıştır|تشغيل|चलाएँ|运行|実行|실행
80% of runs finished by then|El 80 % de las simulaciones terminó antes|80 % des simulations finissent avant|80 % der Läufe endeten bis dahin|80% das simulações terminam até lá|L'80% delle simulazioni finisce entro|80% symulacji kończy się do tego dnia|Denemelerin %80'i bu tarihe dek bitti|انتهت 80% من المحاكاات بحلول ذلك|80% सिमुलेशन तब तक पूरे हुए|80% 的模拟在此前完成|試算の80%がこの日までに完了|시뮬레이션의 80%가 이때까지 완료
What the finish depends on|De qué depende la fecha final|De quoi dépend la fin|Wovon das Ende abhängt|Do que depende o término|Da cosa dipende la fine|Od czego zależy koniec|Bitiş neye bağlı|على ماذا يعتمد الانتهاء|समाप्ति किस पर निर्भर है|完工取决于什么|完了日を左右する作業|준공을 좌우하는 작업
Critical now|Crítico ahora|Critique maintenant|Jetzt kritisch|Crítico agora|Critico ora|Teraz krytyczne|Şu an kritik|حرج الآن|अभी क्रिटिकल|当前关键|現在クリティカル|현재 주공정
Runs on the longest path|Simulaciones en la ruta más larga|Simulations sur le chemin le plus long|Läufe auf dem längsten Weg|Simulações no caminho mais longo|Simulazioni sul percorso più lungo|Symulacje na najdłuższej ścieżce|En uzun yoldaki denemeler|المحاكاة على أطول مسار|सबसे लंबे पथ पर सिमुलेशन|在最长路径上的次数|最長パス上の割合|최장 경로 포함 비율
Yes|Sí|Oui|Ja|Sim|Sì|Tak|Evet|نعم|हाँ|是|はい|예
No|No|Non|Nein|Não|No|Nie|Hayır|لا|नहीं|否|いいえ|아니요
Building sequence|Secuencia constructiva|Ordre de construction|Bauablauf|Sequência construtiva|Sequenza costruttiva|Kolejność robót|Yapım sırası|تسلسل البناء|निर्माण क्रम|施工顺序|施工順序|시공 순서
Nothing to raise.|Nada que señalar.|Rien à signaler.|Keine Hinweise.|Nada a apontar.|Nulla da segnalare.|Brak uwag.|Not yok.|لا ملاحظات.|कोई टिप्पणी नहीं।|没有问题。|指摘事項なし。|지적 사항 없음.
DCMA 14-point assessment|Evaluación DCMA de 14 puntos|Évaluation DCMA en 14 points|DCMA-14-Punkte-Prüfung|Avaliação DCMA de 14 pontos|Valutazione DCMA a 14 punti|Ocena DCMA (14 punktów)|DCMA 14 nokta değerlendirmesi|تقييم DCMA ذو 14 نقطة|DCMA 14-बिंदु मूल्यांकन|DCMA 14 点评估|DCMA 14項目評価|DCMA 14개 항목 평가
Check|Control|Contrôle|Prüfpunkt|Verificação|Controllo|Kontrola|Kontrol|الفحص|जाँच|检查项|項目|점검
Result|Resultado|Résultat|Ergebnis|Resultado|Risultato|Wynik|Sonuç|النتيجة|परिणाम|结果|結果|결과
Guide|Guía|Repère|Richtwert|Referência|Riferimento|Wytyczna|Ölçüt|المعيار|मानक|参考值|目安|기준
Pass|Bien|OK|OK|OK|OK|OK|Tamam|ناجح|ठीक|通过|合格|통과
Look|Revisar|À voir|Prüfen|Rever|Da vedere|Sprawdź|İncele|راجع|देखें|需查看|要確認|확인 필요
Not run|No ejecutado|Non exécuté|Nicht geprüft|Não executado|Non eseguito|Nie sprawdzono|Çalışmadı|لم يُنفذ|नहीं चला|未运行|未実施|미실행
Logic|Lógica|Logique|Logik|Lógica|Logica|Logika|Mantık|المنطق|तर्क|逻辑|論理|논리
Leads|Adelantos|Avances|Negative Zeitabstände|Antecipações|Anticipi|Wyprzedzenia|Öne almalar|التقديمات|लीड|提前量|リード|선행 시간
Lags|Desfases|Décalages|Zeitabstände|Esperas|Ritardi di legame|Opóźnienia relacji|Beklemeler|الفواصل|लैग|滞后量|ラグ|지연 시간
Link types|Tipos de vínculo|Types de liens|Verknüpfungsarten|Tipos de vínculo|Tipi di legame|Typy relacji|İlişki türleri|أنواع الروابط|लिंक प्रकार|逻辑关系类型|リンクの種類|연결 유형
Hard constraints|Restricciones rígidas|Contraintes fortes|Harte Einschränkungen|Restrições rígidas|Vincoli rigidi|Twarde ograniczenia|Katı kısıtlar|القيود الصارمة|कठोर प्रतिबंध|强制约束|強い制約|강제 제약
High float|Holgura alta|Marge élevée|Hoher Puffer|Folga alta|Margine alto|Duży zapas|Yüksek bolluk|سماح مرتفع|अधिक फ़्लोट|高时差|大きな余裕|과다 여유
Negative float|Holgura negativa|Marge négative|Negativer Puffer|Folga negativa|Margine negativo|Ujemny zapas|Negatif bolluk|سماح سالب|ऋणात्मक फ़्लोट|负时差|負の余裕|음의 여유
Long activities|Actividades largas|Tâches longues|Lange Vorgänge|Atividades longas|Attività lunghe|Długie zadania|Uzun faaliyetler|أنشطة طويلة|लंबी गतिविधियाँ|长工期作业|長い作業|장기 작업
Invalid dates|Fechas no válidas|Dates non valides|Ungültige Termine|Datas inválidas|Date non valide|Nieprawidłowe daty|Geçersiz tarihler|تواريخ غير صالحة|अमान्य तिथियाँ|无效日期|無効な日付|잘못된 날짜
Resources|Recursos|Ressources|Ressourcen|Recursos|Risorse|Zasoby|Kaynaklar|الموارد|संसाधन|资源|資源|자원
Missed activities|Actividades incumplidas|Tâches manquées|Verfehlte Vorgänge|Atividades perdidas|Attività mancate|Niedotrzymane zadania|Kaçırılan faaliyetler|أنشطة فائتة|छूटी गतिविधियाँ|未按期作业|未達の作業|미달성 작업
Critical path test|Prueba de ruta crítica|Test du chemin critique|Test des kritischen Wegs|Teste do caminho crítico|Test del percorso critico|Test ścieżki krytycznej|Kritik yol testi|اختبار المسار الحرج|क्रिटिकल पाथ परीक्षण|关键路径测试|クリティカルパス試験|주공정 시험
Critical path length index|Índice de longitud de ruta crítica|Indice de longueur du chemin critique|Index der kritischen Weglänge|Índice de duração do caminho crítico|Indice di lunghezza del percorso critico|Wskaźnik długości ścieżki krytycznej|Kritik yol uzunluk endeksi|مؤشر طول المسار الحرج|क्रिटिकल पाथ लंबाई सूचकांक|关键路径长度指数|クリティカルパス長さ指数|주공정 길이 지수
Baseline execution index|Índice de ejecución de línea base|Indice d'exécution de la référence|Basisplan-Erfüllungsindex|Índice de execução da linha de base|Indice di esecuzione baseline|Wskaźnik realizacji planu bazowego|Temel plan gerçekleşme endeksi|مؤشر تنفيذ خط الأساس|बेसलाइन निष्पादन सूचकांक|基准执行指数|ベースライン実行指数|기준 계획 이행 지수
Contract finish|Fin de contrato|Fin contractuelle|Vertragsende|Término contratual|Fine contrattuale|Koniec umowny|Sözleşme bitişi|نهاية العقد|अनुबंध समाप्ति|合同完工|契約完了日|계약 준공일
Contract|Contrato|Contrat|Vertrag|Contrato|Contratto|Umowa|Sözleşme|العقد|अनुबंध|合同|契約|계약
Scheduled|Programado|Prévu|Geplant|Programado|Programmato|Planowany|Planlanan|المجدول|नियोजित|计划|予定|계획
Project calendar|Calendario del proyecto|Calendrier du projet|Projektkalender|Calendário do projeto|Calendario di progetto|Kalendarz projektu|Proje takvimi|تقويم المشروع|परियोजना कैलेंडर|项目日历|プロジェクトカレンダー|프로젝트 달력
Repeat|Repetir|Répéter|Wiederholen|Repetir|Ripeti|Powtórz|Tekrarla|تكرار|दोहराएँ|重复|繰り返す|반복
Create schedule|Crear programa|Créer le planning|Terminplan erstellen|Criar cronograma|Crea programma|Utwórz harmonogram|Program oluştur|إنشاء الجدول|शेड्यूल बनाएँ|创建计划|工程表を作成|공정표 만들기
Make a schedule from a list|Crear un programa a partir de una lista|Créer un planning à partir d'une liste|Terminplan aus einer Liste|Criar cronograma a partir de uma lista|Crea un programma da un elenco|Harmonogram z listy|Listeden program yap|إنشاء جدول من قائمة|सूची से शेड्यूल बनाएँ|从列表创建计划|リストから工程表を作成|목록으로 공정표 만들기
List|Lista|Liste|Liste|Lista|Elenco|Lista|Liste|القائمة|सूची|列表|リスト|목록
Copy AI prompt|Copiar instrucción para IA|Copier la consigne pour l'IA|KI-Anweisung kopieren|Copiar instrução para IA|Copia prompt per l'IA|Kopiuj polecenie dla AI|Yapay zekâ istemini kopyala|نسخ تعليمات الذكاء الاصطناعي|AI प्रॉम्प्ट कॉपी करें|复制 AI 提示词|AI用プロンプトをコピー|AI 프롬프트 복사
Set it up|Configurar|Configuration|Einrichten|Configurar|Configurazione|Konfiguracja|Kurulum|الإعداد|सेटअप|设置|設定方法|설정
Watch it work|Verlo trabajar|Le voir travailler|Live mitverfolgen|Ver funcionando|Guardalo lavorare|Zobacz na żywo|Çalışırken izle|شاهده يعمل|काम करते देखें|实时查看|作業を見る|작업 실시간 보기
Any other AI chat|Cualquier otro chat de IA|Tout autre chat IA|Jeder andere KI-Chat|Qualquer outro chat de IA|Qualsiasi altra chat IA|Inny czat AI|Diğer yapay zekâ sohbetleri|أي محادثة ذكاء اصطناعي أخرى|कोई अन्य AI चैट|其他 AI 聊天|その他のAIチャット|기타 AI 채팅
Save to a linked file|Guardar en un archivo vinculado|Enregistrer dans un fichier lié|In verknüpfte Datei speichern|Salvar em arquivo vinculado|Salva in un file collegato|Zapisz do połączonego pliku|Bağlı dosyaya kaydet|حفظ في ملف مرتبط|लिंक की गई फ़ाइल में सहेजें|保存到关联文件|リンクファイルに保存|연결 파일에 저장
Open a linked file|Abrir un archivo vinculado|Ouvrir un fichier lié|Verknüpfte Datei öffnen|Abrir arquivo vinculado|Apri un file collegato|Otwórz połączony plik|Bağlı dosya aç|فتح ملف مرتبط|लिंक की गई फ़ाइल खोलें|打开关联文件|リンクファイルを開く|연결 파일 열기
Copy schedule for AI|Copiar programa para IA|Copier le planning pour l'IA|Terminplan für KI kopieren|Copiar cronograma para IA|Copia programma per l'IA|Kopiuj harmonogram dla AI|Programı yapay zekâ için kopyala|نسخ الجدول للذكاء الاصطناعي|AI के लिए शेड्यूल कॉपी करें|复制计划给 AI|AI用に工程表をコピー|AI용 공정표 복사
Make a schedule with AI|Crear un programa con IA|Créer un planning avec une IA|Terminplan mit KI erstellen|Criar cronograma com IA|Crea un programma con l'IA|Utwórz harmonogram z AI|Yapay zekâ ile program yap|إنشاء جدول بالذكاء الاصطناعي|AI से शेड्यूल बनाएँ|用 AI 创建计划|AIで工程表を作成|AI로 공정표 만들기
Finish moved from {0} to {1}|La fecha final pasó de {0} a {1}|La fin est passée du {0} au {1}|Ende verschoben von {0} auf {1}|O término mudou de {0} para {1}|La fine è passata da {0} a {1}|Koniec przesunięty z {0} na {1}|Bitiş {0} tarihinden {1} tarihine kaydı|انتقل الانتهاء من {0} إلى {1}|समाप्ति {0} से {1} हुई|完工从 {0} 变为 {1}|完了日が{0}から{1}に変わりました|완료일이 {0}에서 {1}(으)로 변경
{n} late|{0} de retraso|{0} de retard|{0} verspätet|{0} de atraso|{0} di ritardo|{0} opóźnienia|{0} geç|متأخر {0}|{0} देर|延迟 {0}|{0}遅れ|{0} 지연
{n} early|{0} de adelanto|{0} d'avance|{0} früher|{0} adiantado|{0} di anticipo|{0} przed terminem|{0} erken|مبكر {0}|{0} पहले|提前 {0}|{0}早い|{0} 빠름
{n} later|{0} más tarde|{0} plus tard|{0} später|{0} depois|{0} più tardi|{0} później|{0} sonra|متأخر {0}|{0} बाद|推迟 {0}|{0}遅く|{0} 늦음
{n} earlier|{0} antes|{0} plus tôt|{0} früher|{0} antes|{0} prima|{0} wcześniej|{0} önce|أبكر {0}|{0} पहले|提前 {0}|{0}早く|{0} 이름
on time|a tiempo|à l'heure|pünktlich|no prazo|in tempo|w terminie|zamanında|في الموعد|समय पर|按时|予定どおり|정시
{n} activities, {n} links|Actividades: {0}, vínculos: {1}|Tâches : {0}, liens : {1}|Vorgänge: {0}, Verknüpfungen: {1}|Atividades: {0}, vínculos: {1}|Attività: {0}, legami: {1}|Zadania: {0}, relacje: {1}|{0} faaliyet, {1} ilişki|الأنشطة: {0}، الروابط: {1}|गतिविधियाँ: {0}, लिंक: {1}|{0} 项作业，{1} 个逻辑关系|作業{0}件、リンク{1}件|작업 {0}건, 연결 {1}건
{n} activities|Actividades: {0}|Tâches : {0}|Vorgänge: {0}|Atividades: {0}|Attività: {0}|Zadania: {0}|{0} faaliyet|الأنشطة: {0}|गतिविधियाँ: {0}|{0} 项作业|作業{0}件|작업 {0}건
{n} open roadblocks|Obstáculos abiertos: {0}|Blocages ouverts : {0}|Offene Hindernisse: {0}|Impedimentos abertos: {0}|Ostacoli aperti: {0}|Otwarte przeszkody: {0}|{0} açık engel|العوائق المفتوحة: {0}|खुली बाधाएँ: {0}|{0} 个未解除障碍|未解消の障害{0}件|미해소 장애 {0}건
Show all {n}|Mostrar los {0}|Tout afficher ({0})|Alle {0} anzeigen|Mostrar todos ({0})|Mostra tutti ({0})|Pokaż wszystkie ({0})|Tümünü göster ({0})|عرض الكل ({0})|सभी {0} दिखाएँ|显示全部 {0} 项|{0}件すべて表示|{0}건 모두 보기
The longer explanations are in English for now, and the building sequence check reads English activity names only.|Las explicaciones largas están en inglés por ahora, y la secuencia constructiva solo lee nombres de actividad en inglés.|Les explications longues sont en anglais pour l'instant, et l'ordre de construction ne lit que des noms de tâches en anglais.|Längere Erklärungen sind vorerst auf Englisch, und die Bauablaufprüfung liest nur englische Vorgangsnamen.|As explicações longas estão em inglês por enquanto, e a sequência construtiva só lê nomes em inglês.|Le spiegazioni lunghe sono per ora in inglese e la sequenza costruttiva legge solo nomi in inglese.|Dłuższe wyjaśnienia są na razie po angielsku, a kolejność robót rozpoznaje tylko angielskie nazwy.|Uzun açıklamalar şimdilik İngilizcedir; yapım sırası denetimi yalnızca İngilizce adları okur.|الشروح الطويلة بالإنجليزية حالياً، وفحص تسلسل البناء يقرأ أسماء الأنشطة الإنجليزية فقط.|लंबी व्याख्याएँ अभी अंग्रेज़ी में हैं, और निर्माण क्रम जाँच केवल अंग्रेज़ी नाम पढ़ती है।|较长的说明目前为英文，施工顺序检查只识别英文作业名称。|長い説明は現在英語です。施工順序チェックは英語の作業名のみ対応しています。|긴 설명은 현재 영어로 표시되며, 시공 순서 점검은 영어 작업명만 인식합니다.`;
  const TABLE = ROWS.trim().split('\n').map((l) => l.split('|')), exact = new Map(), shaped = [];
  for (const r of TABLE) { if (!/\{/.test(r[0])) { exact.set(r[0], r); continue; }
    // {n} stands for a number, a percentage, or a number of days already written in the reader's language
    const re = new RegExp('^' + r[0].replace(/[.*+?^$()|[\]\\]/g, '\\$&').replace(/\{n\}/g, '([+-]?[\\d.,]+%?|\\d+ days?)').replace(/\{\d\}/g, '(.+?)') + '$'); shaped.push([re, r]); }
  let now = 'en';
  const plain = (text) => { // days are left to the browser, which knows every language's plurals
    const row = exact.get(text); if (row) return row[ORDER.indexOf(now) + 1]; const d = /^(\d+) days?$/.exec(text); if (d) return new Intl.NumberFormat(now, { style: 'unit', unit: 'day', unitDisplay: 'long', numberingSystem: 'latn' }).format(+d[1]);
    const one = text.replace(/^(\d+) activity(?=$|,)/, '$1 activities').replace(/ link$/, ' links').replace(/^(\d+) open roadblock$/, '$1 open roadblocks');
    for (const [re, r] of shaped) { const m = re.exec(one); if (m) return r[ORDER.indexOf(now) + 1].replace(/\{(\d)\}/g, (_, i) => plain(m[+i + 1])); } return text;
  };
  /** The phrase in the chosen language, or as it is when there is no translation. */
  function tr(text) { if (now === 'en' || typeof text !== 'string') return text; const m = /^(\s*)([\s\S]*?)(\s*)$/.exec(text); return m[2] ? m[1] + plain(m[2]) + m[3] : text; }
  const set = (l) => { now = LANGS[l] ? l : 'en'; return now; }, pick = (list) => { for (const l of list || []) { const k = String(l).slice(0, 2).toLowerCase(); if (LANGS[k]) return k; } return 'en'; };
  return { LANGS, ORDER, TABLE, tr, set, pick, get: () => now, rtl: () => now === 'ar' };
});
