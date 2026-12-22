/* ---------------- constants & content (English + German) ----------------
   Text tokens: {$N} = amount N in the chosen currency; {cost}/{gain} = the card's own amount. */
const TILE = 1.5;
const PAYCHECK = 150, SAVE_RATE = 0.05, BANK_BONUS = 0.10, QUIZ_REWARD = 40, BOOTCAMP_FEE = 50, GOAL_BONUS = 150,
      GIVE_AMT = 10, LATE_FEE = 15, INS_PREMIUM = 10;
const COLORS = ['#e63946','#9b5de5','#00a3c8','#f43d9f'];   // checked for colour-blind separation on the dark UI
const SHAPES = [{id:'orb',icon:'●'},{id:'rocket',icon:'▲'},{id:'gem',icon:'◆'},{id:'donut',icon:'◯'}];
const GOALS = [
  {id:'trip',  name:'Summer Trip',    emoji:'✈️', amount:400,  de:{name:'Sommerreise'}},
  {id:'laptop',name:'New Laptop',     emoji:'💻', amount:600,  de:{name:'Neuer Laptop'}},
  {id:'pc',    name:'Gaming PC',      emoji:'🎮', amount:800,  de:{name:'Gaming-PC'}},
  {id:'car',   name:'First Car Fund', emoji:'🚗', amount:1000, de:{name:'Erstes Auto'}}
];
const DIFFS = {
  easy:  { name:'Easy', sub:'Budget basics', emoji:'🌱', lvl:0, start:400, upgrades:false, tax:false, sellOff:false, credit:false, inflation:false, quizOpts:3,
           feats:['💵 Payday budget, savings &amp; interest','😊 Wellbeing: plan some fun, or burn out','🏪 Buy and trade ventures, collect customer fees','📈 Invest in an index fund — prices move every round','🛡️ Insurance &amp; 🎓 courses that raise your paycheck','🧠 Money Quiz with 3 choices','🛟 Safety net: no debt or bankruptcy — if you can’t pay, you go to Budget Bootcamp','💝 “Give Back” tile instead of taxes'],
           de:{ name:'Leicht', sub:'Budget-Grundlagen',
           feats:['💵 Zahltag-Budget, Sparen &amp; Zinsen','😊 Wohlbefinden: Spaß einplanen, sonst droht Burnout','🏪 Unternehmen kaufen und tauschen, Kundengebühren kassieren','📈 In einen Indexfonds investieren – die Kurse ändern sich jede Runde','🛡️ Versicherung &amp; 🎓 Kurse für ein höheres Gehalt','🧠 Geld-Quiz mit 3 Antworten','🛟 Sicherheitsnetz: keine Schulden, keine Pleite – wer nicht zahlen kann, muss ins Budget-Bootcamp','💝 „Spenden“-Feld statt Steuern'] } },
  medium:{ name:'Medium', sub:'Real-world costs', emoji:'⚖️', lvl:1, start:300, upgrades:true, tax:true, sellOff:true, credit:false, inflation:false, quizOpts:4,
           feats:['✅ Everything in Easy','⭐ Upgrade ventures (a full set unlocks ⭐⭐ and ⭐⭐⭐)','🚀 A riskier single stock to invest in','🧾 Income tax taken from every paycheck &amp; bigger surprise costs','🏚️ Short on cash? Ventures get sold at half price','💥 Can’t pay at all = bankrupt'],
           de:{ name:'Mittel', sub:'Echte Kosten',
           feats:['✅ Alles aus „Leicht“','⭐ Unternehmen ausbauen (eine ganze Gruppe schaltet ⭐⭐ und ⭐⭐⭐ frei)','🚀 Eine riskantere Einzelaktie zum Investieren','🧾 Einkommensteuer wird vom Gehalt abgezogen &amp; größere Überraschungskosten','🏚️ Zu wenig Geld? Unternehmen werden zum halben Preis verkauft','💥 Gar nicht zahlen können = pleite'] } },
  hard:  { name:'Hard', sub:'Credit & debt', emoji:'🔥', lvl:2, start:250, upgrades:true, tax:true, sellOff:true, credit:true, inflation:true, quizOpts:4,
           feats:['✅ Everything in Medium','💳 Borrow money — loans cover shortfalls too','📊 Credit score sets your interest rate and borrowing limit','📅 Minimum debt payment due at every Payday, before your paycheck arrives — miss it and your score drops','📈 Inflation: prices rise 10% every 5 rounds','🛒 Credit-card, buy-now-pay-later &amp; payday-loan cards'],
           de:{ name:'Schwer', sub:'Kredit & Schulden',
           feats:['✅ Alles aus „Mittel“','💳 Geld leihen – Kredite decken auch Engpässe','📊 Deine Bonität bestimmt Zinssatz und Kreditrahmen','📅 Mindestrate an jedem Zahltag, fällig bevor das Gehalt kommt – verpasst du sie, sinkt deine Bonität','📈 Inflation: Preise steigen alle 5 Runden um 10 %','🛒 Karten zu Kreditkarten, „Jetzt kaufen, später zahlen“ &amp; Sofortkrediten'] } }
};
const GROUPS = {
  A:{name:'Starter Hustles', color:'#f79d65', de:{name:'Einsteiger-Jobs'}},
  B:{name:'Service Gigs',    color:'#f9c74f', de:{name:'Service-Jobs'}},
  C:{name:'Maker Biz',       color:'#43aa8b', de:{name:'Kreativ-Business'}},
  D:{name:'Digital Empire',  color:'#5b8fd6', de:{name:'Digital-Imperium'}}
};
const TILES = [
  {t:'payday',    name:'PAYDAY',          emoji:'💵', de:{name:'ZAHLTAG'}},
  {t:'venture',g:'A', name:'Lemonade Stand', emoji:'🍋', price:60,  de:{name:'Limonadenstand'}},
  {t:'quiz',      name:'Money Quiz',      emoji:'🧠', de:{name:'Geld-Quiz'}},
  {t:'venture',g:'A', name:'Dog Walking',    emoji:'🐕', price:70,  de:{name:'Gassi-Service'}},
  {t:'bill',      name:'Phone Bill',      emoji:'📱', amount:30, de:{name:'Handyrechnung'}},
  {t:'venture',g:'A', name:'Lawn Care',      emoji:'🌱', price:80,  de:{name:'Rasenpflege'}},
  {t:'bootcamp',  name:'Budget Bootcamp', emoji:'🏕️', de:{name:'Budget-Bootcamp'}},
  {t:'venture',g:'B', name:'Tutoring',       emoji:'📚', price:100, de:{name:'Nachhilfe'}},
  {t:'life',      name:'Life Happens',    emoji:'🎲', de:{name:'Lebenskarte'}},
  {t:'venture',g:'B', name:'Bake Sale',      emoji:'🧁', price:110, de:{name:'Kuchenverkauf'}},
  {t:'mall',      name:'Impulse Mall',    emoji:'🛍️', de:{name:'Impuls-Shop'}},
  {t:'venture',g:'B', name:'Babysitting',    emoji:'🧸', price:120, de:{name:'Babysitten'}},
  {t:'market',    name:'Stock Market',    emoji:'📈', de:{name:'Börse'}},
  {t:'venture',g:'C', name:'Bike Repair',    emoji:'🚲', price:140, de:{name:'Radreparatur'}},
  {t:'bank',      name:'Savings Bank',    emoji:'🏦', de:{name:'Sparbank'}},
  {t:'venture',g:'C', name:'Thrift Flipping',emoji:'👕', price:150, de:{name:'Secondhand-Handel'}},
  {t:'quiz',      name:'Money Quiz',      emoji:'🧠', de:{name:'Geld-Quiz'}},
  {t:'venture',g:'C', name:'Art Commissions',emoji:'🎨', price:160, de:{name:'Kunstaufträge'}},
  {t:'gobootcamp',name:'Overspent!',      emoji:'🚨', de:{name:'Überzogen!'}},
  {t:'venture',g:'D', name:'Web Design',     emoji:'💻', price:180, de:{name:'Webdesign'}},
  {t:'life',      name:'Life Happens',    emoji:'🎲', de:{name:'Lebenskarte'}},
  {t:'venture',g:'D', name:'Video Channel',  emoji:'🎬', price:200, de:{name:'Videokanal'}},
  {t:'tax',       name:'Tax Office',      emoji:'🧾', de:{name:'Finanzamt'}},
  {t:'venture',g:'D', name:'App Startup',    emoji:'🚀', price:220, de:{name:'App-Startup'}}
];
const DESC = {
  payday:{en:'Pass or land here to collect your paycheck (it starts at {$150}) and split it with your budget: needs (cash), wants (fun money) and savings. Savings earn 5% interest and your ventures pay side-hustle income.',
          de:'Wer hier vorbeikommt oder landet, bekommt sein Gehalt (am Anfang {$150}) und teilt es mit dem Budget auf: Bedürfnisse (Bargeld), Wünsche (Spaß-Geld) und Sparen. Erspartes bringt 5 % Zinsen, deine Unternehmen bringen Nebenverdienst.'},
  paydayHard:{en:' Loan interest and your minimum debt payment are due here too — before your paycheck arrives, so keep enough cash.', de:' Hier werden auch Kreditzinsen und deine Mindestrate fällig – noch bevor das Gehalt kommt. Behalte also genug Bargeld.'},
  quiz:{en:'Answer a money question. Get it right and earn {$40}.', de:'Beantworte eine Geldfrage. Richtig? Dann bekommst du {$40}.'},
  life:{en:'Draw a Life Happens card: surprise costs, windfalls and tricky choices. 🛡️ Insurance covers damage to phones, laptops and bikes, and accidents.', de:'Zieh eine Lebenskarte: Überraschungskosten, Geldsegen und knifflige Entscheidungen. 🛡️ Eine Versicherung zahlt bei Schäden an Handy, Laptop und Fahrrad und bei Unfällen.'},
  mall:{en:'Temptation! Decide whether to buy something you want. Treats paid from your fun money are planned — anything beyond that is an impulse buy.', de:'Versuchung! Entscheide, ob du dir etwas kaufst. Was aus deinem Spaß-Geld bezahlt wird, ist eingeplant – alles darüber hinaus ist ein Spontankauf.'},
  bank:{en:'Land here for a 10% bonus on your savings balance. The more you have saved, the bigger the bonus.', de:'Landest du hier, bekommst du 10 % Bonus auf dein Erspartes. Je mehr du gespart hast, desto größer der Bonus.'},
  bill:{en:'A fixed expense you pay every time you land here.', de:'Eine Fixkosten-Rechnung, die du jedes Mal zahlst, wenn du hier landest.'},
  tax:{en:'Income tax on your paycheck is already taken out at Payday. Here you pay 10% tax on the side-hustle income your ventures earned since your last visit.', de:'Die Einkommensteuer auf dein Gehalt wird schon am Zahltag abgezogen. Hier zahlst du 10 % Steuer auf den Nebenverdienst, den deine Unternehmen seit deinem letzten Besuch eingebracht haben.'},
  give:{en:'No taxes on Easy! Instead, choose whether to donate {$10} to a cause you care about.', de:'Auf „Leicht“ gibt es keine Steuern! Stattdessen entscheidest du, ob du {$10} für einen guten Zweck spendest.'},
  bootcamp:{en:'Just visiting! If you overspend you get sent here and sit out a turn (or pay {fee} to leave early).', de:'Nur zu Besuch! Wer zu viel ausgibt, muss hierher und eine Runde aussetzen (oder {fee} zahlen, um früher zu gehen).'},
  market:{en:'Prices move every round. Land here to collect a 3% dividend on your index fund and to buy or sell. Investing can grow your money faster than savings — but it can also fall.', de:'Die Kurse ändern sich jede Runde. Landest du hier, bekommst du 3 % Dividende auf deinen Indexfonds und kannst kaufen oder verkaufen. Investieren kann dein Geld schneller wachsen lassen als Sparen – aber es kann auch fallen.'},
  gobootcamp:{en:'Overspent! Go straight to Budget Bootcamp and skip your next turn. No paycheck for passing Payday.', de:'Überzogen! Geh direkt ins Budget-Bootcamp und setz eine Runde aus. Kein Gehalt fürs Vorbeiziehen am Zahltag.'}
};
const LESSON = {
  payday:{en:'“Pay yourself first” — plan your savings before you spend. The 50/30/20 rule is a great starting point.', de:'„Bezahl zuerst dich selbst“ – plane dein Sparen, bevor du ausgibst. Die 50/30/20-Regel ist ein guter Start.'},
  quiz:{en:'Financial knowledge is a skill that pays you back for life.', de:'Finanzwissen ist eine Fähigkeit, die sich ein Leben lang auszahlt.'},
  life:{en:'Emergencies are normal. An emergency fund means a surprise is an inconvenience, not a crisis.', de:'Notfälle sind normal. Mit einem Notgroschen ist eine Überraschung nur ärgerlich – keine Krise.'},
  mall:{en:'Try the 24-hour rule: wait a day before buying a want. Often the urge fades.', de:'Probier die 24-Stunden-Regel: Warte einen Tag, bevor du dir einen Wunsch kaufst. Oft vergeht die Lust.'},
  bank:{en:'Compound interest: you earn interest on your interest. Start early!', de:'Zinseszins: Du bekommst Zinsen auf deine Zinsen. Fang früh an!'},
  bill:{en:'Fixed expenses (phone, rent, subscriptions) come every month. Budget for them first.', de:'Fixkosten (Handy, Miete, Abos) kommen jeden Monat. Plane sie zuerst ein.'},
  tax:{en:'Your take-home (net) pay is less than your gross pay because of taxes.', de:'Dein Nettogehalt ist wegen der Steuern niedriger als dein Bruttogehalt.'},
  give:{en:'Many people budget a small “giving” amount. Generosity is part of a healthy money plan.', de:'Viele planen einen kleinen Betrag zum Spenden ein. Großzügigkeit gehört zu einem gesunden Geldplan.'},
  bootcamp:{en:'Tracking every expense for one week is the fastest way to find leaks in a budget.', de:'Eine Woche lang jede Ausgabe aufzuschreiben ist der schnellste Weg, Lecks im Budget zu finden.'},
  market:{en:'Spread your money out (diversify) and think long-term. Prices go up and down, but a broad index fund has grown over the long run.', de:'Verteil dein Geld (streuen) und denk langfristig. Kurse gehen rauf und runter, aber ein breiter Indexfonds ist langfristig gewachsen.'},
  gobootcamp:{en:'Overspending happens when you don’t track. A budget is a plan, not a punishment.', de:'Zu viel ausgeben passiert, wenn man nicht mitschreibt. Ein Budget ist ein Plan, keine Strafe.'},
  venture:{en:'Assets earn money for you. Buying something that earns income is investing, not just spending.', de:'Vermögenswerte verdienen Geld für dich. Etwas zu kaufen, das Einkommen bringt, ist Investieren – nicht nur Ausgeben.'},
  trade:{en:'A good trade helps both sides. Think about what a venture will EARN you, not just its price — completing a set doubles your fees.', de:'Ein guter Tausch hilft beiden Seiten. Denk daran, was ein Unternehmen dir EINBRINGT, nicht nur an den Preis – eine ganze Gruppe verdoppelt deine Gebühren.'},
  wellbeing:{en:'Money is a tool for a good life. Plan some fun into every budget: time with friends, sport and experiences lift your mood more, and for longer, than buying stuff. Cut all fun and you burn out.', de:'Geld ist ein Werkzeug für ein gutes Leben. Plan in jedes Budget etwas Spaß ein: Zeit mit Freunden, Sport und Erlebnisse heben die Stimmung stärker und länger als neue Sachen. Wer jeden Spaß streicht, brennt aus.'},
  insurance:{en:'Insurance: many people each pay a small premium, and the money pays for the few who have bad luck. On average you pay more than you get back, but a big loss can’t knock you out.', de:'Versicherung: Viele zahlen eine kleine Prämie, und davon wird der Schaden der wenigen bezahlt, die Pech haben. Im Schnitt zahlst du mehr ein, als du zurückbekommst – aber ein großer Schaden wirft dich nicht um.'},
  education:{en:'Education is an investment: you pay now and earn more at every Payday after. The earlier you start, the more Paydays it pays off.', de:'Bildung ist eine Investition: Du zahlst jetzt und verdienst danach an jedem Zahltag mehr. Je früher du anfängst, desto öfter zahlt es sich aus.'},
  budget:{en:'50/30/20 rule: about half for needs and bills, 30% for wants, 20% for savings. Adjust it to your goals!', de:'50/30/20-Regel: etwa die Hälfte für Bedürfnisse und Rechnungen, 30 % für Wünsche, 20 % fürs Sparen. Pass sie an deine Ziele an!'}
};

const QUIZ = [
  {q:'What is an emergency fund?', a:['Money set aside for unexpected costs','Money for holiday shopping','A loan from your bank','Your weekly allowance'], why:'An emergency fund covers surprises like a broken phone or car repair, so you don’t need to borrow.',
   de:{q:'Was ist ein Notgroschen?', a:['Geld, das für unerwartete Kosten zurückgelegt wird','Geld für Weihnachtseinkäufe','Ein Kredit von deiner Bank','Dein wöchentliches Taschengeld'], why:'Ein Notgroschen deckt Überraschungen wie ein kaputtes Handy oder eine Autoreparatur ab – ohne dass du dir Geld leihen musst.'}},
  {q:'In the 50/30/20 budget rule, what is the 20% for?', a:['Savings and paying off debt','Food','Entertainment','Rent'], why:'50% needs, 30% wants, 20% savings and debt repayment.',
   de:{q:'Wofür sind bei der 50/30/20-Regel die 20 % gedacht?', a:['Sparen und Schulden abbezahlen','Essen','Freizeit','Miete'], why:'50 % für Bedürfnisse, 30 % für Wünsche, 20 % fürs Sparen und den Schuldenabbau.'}},
  {q:'Compound interest means…', a:['You earn interest on your interest too','Interest is paid only once','The bank keeps your interest','Interest that goes down over time'], why:'Interest is added to your balance, and the next round of interest is calculated on the bigger balance.',
   de:{q:'Zinseszins bedeutet …', a:['Du bekommst auch Zinsen auf deine Zinsen','Zinsen werden nur einmal gezahlt','Die Bank behält deine Zinsen','Zinsen, die mit der Zeit sinken'], why:'Zinsen werden deinem Guthaben gutgeschrieben – und beim nächsten Mal vom größeren Betrag berechnet.'}},
  {q:'Which of these is a NEED?', a:['Groceries','Concert tickets','A new game skin','Designer hoodie'], why:'Needs keep you healthy and safe. Wants are nice-to-haves.',
   de:{q:'Was davon ist ein BEDÜRFNIS?', a:['Lebensmittel','Konzertkarten','Ein neuer Game-Skin','Designer-Hoodie'], why:'Bedürfnisse halten dich gesund und sicher. Wünsche sind schön, aber nicht nötig.'}},
  {q:'What is “net pay”?', a:['What you take home after taxes and deductions','Your pay before taxes','Your hourly rate','Money you earn online'], why:'Gross pay is the full amount; net pay is what actually lands in your account.',
   de:{q:'Was ist das „Nettogehalt“?', a:['Was nach Steuern und Abgaben übrig bleibt','Dein Lohn vor Steuern','Dein Stundenlohn','Geld, das du online verdienst'], why:'Brutto ist der volle Betrag – netto ist, was wirklich auf deinem Konto landet.'}},
  {q:'A credit score mostly shows…', a:['How reliably you repay borrowed money','How much money you have saved','Your school grades','How much you earn'], why:'Lenders use credit scores to judge how risky it is to lend to you.',
   de:{q:'Deine Bonität (Kreditwürdigkeit) zeigt vor allem …', a:['Wie zuverlässig du geliehenes Geld zurückzahlst','Wie viel du gespart hast','Deine Schulnoten','Wie viel du verdienst'], why:'Banken prüfen deine Bonität, um einzuschätzen, wie riskant es ist, dir Geld zu leihen.'}},
  {q:'If you only pay the minimum on a credit card balance…', a:['You pay much more in interest over time','The balance disappears','You get a reward','Your interest rate drops'], why:'Minimum payments mostly cover interest, so the debt lasts much longer and costs more.',
   de:{q:'Wenn du bei einer Kreditkarte nur die Mindestrate zahlst …', a:['zahlst du über die Zeit viel mehr Zinsen','verschwindet der Rest','bekommst du eine Belohnung','sinkt dein Zinssatz'], why:'Die Mindestrate deckt hauptsächlich die Zinsen – die Schulden bleiben viel länger und kosten mehr.'}},
  {q:'What does APR stand for?', a:['Annual Percentage Rate','Average Payment Rule','Account Profit Return','Automatic Pay Raise'], why:'APR is the yearly cost of borrowing, shown as a percentage.',
   de:{q:'Was gibt der „effektive Jahreszins“ an?', a:['Die gesamten jährlichen Kosten eines Kredits in Prozent','Die monatliche Sparrate','Den Gewinn eines Aktienfonds','Eine automatische Gehaltserhöhung'], why:'Der effektive Jahreszins zeigt die echten jährlichen Kosten eines Kredits – damit kannst du Angebote vergleichen.'}},
  {q:'A budget is…', a:['A plan for how you’ll spend and save money','A list of things you want','A type of bank account','A tax form'], why:'A budget tells your money where to go instead of wondering where it went.',
   de:{q:'Ein Budget ist …', a:['Ein Plan, wie du Geld ausgibst und sparst','Eine Wunschliste','Eine Art Bankkonto','Ein Steuerformular'], why:'Mit einem Budget sagst du deinem Geld, wohin es gehen soll – statt dich zu fragen, wo es geblieben ist.'}},
  {q:'What does “pay yourself first” mean?', a:['Save a set amount as soon as you get paid','Buy something fun on payday','Pay your friends back first','Pay your bills late'], why:'Saving first makes it automatic — you budget with what’s left.',
   de:{q:'Was bedeutet „Bezahl zuerst dich selbst“?', a:['Gleich am Zahltag einen fixen Betrag sparen','Am Zahltag etwas Lustiges kaufen','Zuerst Freunden Geld zurückgeben','Rechnungen zu spät zahlen'], why:'Wenn du zuerst sparst, passiert es automatisch – und du planst mit dem, was übrig bleibt.'}},
  {q:'Which is a classic sign of a scam?', a:['Pressure to pay a fee to claim a prize','A receipt after a purchase','A store’s return policy','A bank statement'], why:'Real prizes never require you to pay first. Pressure and urgency are red flags.',
   de:{q:'Was ist ein typisches Zeichen für Betrug?', a:['Druck, eine Gebühr für einen Gewinn zu zahlen','Eine Quittung nach dem Einkauf','Die Rückgaberegeln eines Geschäfts','Ein Kontoauszug'], why:'Echte Gewinne verlangen nie, dass du zuerst zahlst. Druck und Zeitnot sind Warnsignale.'}},
  {q:'Diversification means…', a:['Spreading money across different investments','Putting all your money in one stock','Keeping cash under your mattress','Only investing in what’s trending'], why:'Spreading out reduces the damage if one investment does badly.', lvl:1,
   de:{q:'Diversifikation bedeutet …', a:['Geld auf verschiedene Anlagen verteilen','Alles in eine einzige Aktie stecken','Bargeld unter der Matratze aufheben','Nur in Trends investieren'], why:'Wer streut, verliert weniger, wenn eine einzelne Anlage schlecht läuft.'}},
  {q:'Inflation means…', a:['Prices rise over time, so money buys less','Prices always fall','Your savings automatically grow','Banks print money for you'], why:'With inflation, {$10} buys a little less each year.',
   de:{q:'Inflation bedeutet …', a:['Preise steigen – Geld kauft weniger','Preise sinken immer','Ersparnisse wachsen automatisch','Banken drucken Geld für dich'], why:'Bei Inflation bekommst du für {$10} jedes Jahr ein bisschen weniger.'}},
  {q:'Opportunity cost is…', a:['What you give up when you choose one option','The price on a tag','A store discount','A bank fee'], why:'Buying sneakers might mean giving up saving for a laptop — that’s the opportunity cost.',
   de:{q:'Opportunitätskosten sind …', a:['Was du aufgibst, wenn du dich für eine Option entscheidest','Der Preis auf dem Etikett','Ein Rabatt im Geschäft','Eine Bankgebühr'], why:'Kaufst du Sneaker, verzichtest du vielleicht aufs Sparen für den Laptop – das sind die Opportunitätskosten.'}},
  {q:'{$100} grows 10% per year, compounded yearly. After 2 years you have…', a:['{$121}','{$120}','{$110}','{$200}'], why:'Year 1: {$110}. Year 2: {$110} + 10% = {$121}. The extra {$1} is interest on interest.', lvl:1,
   de:{q:'{$100} wachsen um 10 % pro Jahr (mit Zinseszins). Nach 2 Jahren hast du …', a:['{$121}','{$120}','{$110}','{$200}'], why:'Jahr 1: {$110}. Jahr 2: {$110} + 10 % = {$121}. Der zusätzliche {$1} ist Zins auf den Zins.'}},
  {q:'A debit card spends…', a:['Money already in your bank account','Money borrowed from the bank','Gift card money only','Money from your credit score'], why:'Debit uses your own money; credit is borrowed money you must repay.',
   de:{q:'Mit einer Debitkarte bezahlst du …', a:['mit Geld, das schon auf deinem Konto ist','mit geliehenem Geld der Bank','nur mit Gutscheinguthaben','mit deiner Bonität'], why:'Debitkarte = dein eigenes Geld; Kreditkarte = geliehenes Geld, das du zurückzahlen musst.'}},
  {q:'A good way to avoid impulse buys is…', a:['Waiting 24–48 hours before buying wants','Shopping when you’re bored','Saving card details on every site','Buying it before it sells out'], why:'A waiting period lets the excitement fade so you can decide calmly.',
   de:{q:'Spontankäufe vermeidest du am besten, indem du …', a:['24–48 Stunden wartest, bevor du Wünsche kaufst','einkaufst, wenn dir langweilig ist','überall deine Kartendaten speicherst','sofort kaufst, bevor es ausverkauft ist'], why:'Eine Wartezeit lässt die Aufregung abklingen, damit du in Ruhe entscheiden kannst.'}},
  {q:'“Subscription creep” is…', a:['Small monthly subscriptions adding up unnoticed','A scary movie service','A kind of loan','A free trial that never ends'], why:'Five {$10} subscriptions is {$600} a year. Review them regularly.',
   de:{q:'Die „Abo-Falle“ bedeutet …', a:['Kleine Monats-Abos summieren sich unbemerkt','Ein gruseliger Streamingdienst','Eine Art Kredit','Eine Gratis-Testphase, die nie endet'], why:'Fünf Abos zu {$10} sind {$600} im Jahr. Überprüfe sie regelmäßig.'}},
  {q:'Which usually has the HIGHEST interest rate?', a:['Payday loans','Savings accounts','Student loans','Mortgages'], why:'Payday loans can have APRs of several hundred percent. Avoid them.', lvl:1,
   de:{q:'Was hat meistens den HÖCHSTEN Zinssatz?', a:['Kurzzeit-Sofortkredite','Sparkonten','Studienkredite','Wohnkredite'], why:'Kurzzeit-Sofortkredite können umgerechnet mehrere hundert Prozent Zinsen pro Jahr kosten. Finger weg!'}},
  {q:'A common emergency-fund goal for adults is…', a:['3–6 months of expenses','One week of expenses','10 years of expenses','Exactly {$50}'], why:'Three to six months of essential expenses covers most job losses or big surprises.',
   de:{q:'Ein übliches Ziel für den Notgroschen von Erwachsenen ist …', a:['3–6 Monatsausgaben','Eine Wochenausgabe','10 Jahresausgaben','Genau {$50}'], why:'Drei bis sechs Monatsausgaben decken die meisten Jobverluste oder großen Überraschungen ab.'}},
  {q:'Rule of 72: at 6% per year, money doubles in about…', a:['12 years','6 years','72 years','2 years'], why:'72 ÷ 6 = 12. Divide 72 by the interest rate to estimate doubling time.', lvl:1,
   de:{q:'72er-Regel: Bei 6 % pro Jahr verdoppelt sich Geld in etwa …', a:['12 Jahren','6 Jahren','72 Jahren','2 Jahren'], why:'72 ÷ 6 = 12. Teile 72 durch den Zinssatz, um die Verdopplungszeit zu schätzen.'}},
  {q:'Which is a FIXED expense?', a:['A monthly phone plan','Eating out','Movie tickets','Birthday gifts'], why:'Fixed expenses cost the same every month; variable expenses change.',
   de:{q:'Was ist eine FIXE Ausgabe?', a:['Ein monatlicher Handyvertrag','Essen gehen','Kinokarten','Geburtstagsgeschenke'], why:'Fixkosten sind jeden Monat gleich, variable Kosten ändern sich.'}},
  {q:'Why compare unit prices at the store?', a:['To see which size is cheaper per amount','To find the prettiest package','Because big packs are always cheaper','To earn rewards'], why:'Bigger isn’t always cheaper — unit price shows the real deal.',
   de:{q:'Warum lohnt es sich, im Geschäft den Grundpreis (pro kg oder Liter) zu vergleichen?', a:['Um zu sehen, welche Packung pro Menge billiger ist','Um die schönste Verpackung zu finden','Weil große Packungen immer billiger sind','Um Punkte zu sammeln'], why:'Größer ist nicht immer billiger – der Grundpreis zeigt das echte Angebot.'}},
  {q:'Which keeps your bank account safest?', a:['Never sharing your PIN or passwords','Using your birthday as a PIN','Posting your card online','Clicking links in texts'], why:'Keep PINs and passwords private and be suspicious of unexpected links.',
   de:{q:'Was schützt dein Bankkonto am besten?', a:['PIN und Passwörter nie weitergeben','Dein Geburtsdatum als PIN','Deine Karte online posten','Auf Links in SMS klicken'], why:'Halte PIN und Passwörter geheim und sei bei unerwarteten Links misstrauisch.'}},
  {q:'Why is it smart to start saving early?', a:['More time for compound growth','Banks pay teens double','Prices go down later','You can’t save as an adult'], why:'Time is the biggest ingredient in compound interest.',
   de:{q:'Warum ist es klug, früh mit dem Sparen anzufangen?', a:['Mehr Zeit für den Zinseszins','Banken zahlen Jugendlichen das Doppelte','Preise sinken später','Als Erwachsener kann man nicht sparen'], why:'Zeit ist die wichtigste Zutat für den Zinseszins.'}},
  {q:'What is “credit utilization”?', a:['How much of your available credit you’re using','How many credit cards you have','How often you check your score','Your bank balance'], why:'Using a big share of your limit hurts your score. Keeping it low (often under ~30%) helps.', lvl:2,
   de:{q:'Was bedeutet „Kreditauslastung“?', a:['Wie viel von deinem Kreditrahmen du nutzt','Wie viele Kreditkarten du hast','Wie oft du deine Bonität prüfst','Dein Kontostand'], why:'Wer einen großen Teil des Rahmens ausschöpft, wirkt riskanter. Wenig nutzen (oft unter ~30 %) hilft.'}},
  {q:'Compared with APR, APY also includes…', a:['The effect of compounding','Late fees','Taxes','Inflation'], why:'APY shows real yearly growth with compounding included — handy for comparing savings accounts.', lvl:2,
   de:{q:'Im Vergleich zum Nominalzins berücksichtigt der Effektivzins zusätzlich …', a:['Den Zinseszins (und Gebühren)','Verspätungsgebühren','Steuern','Inflation'], why:'Der Effektivzins zeigt, was über ein Jahr wirklich herauskommt bzw. was ein Kredit wirklich kostet – gut zum Vergleichen.'}},
  {q:'Common credit scores (like FICO) range from…', a:['300 to 850','0 to 100','1 to 10','500 to 1,000'], why:'Higher is better. Around 670+ is generally considered good.', lvl:2,
   de:{q:'Der in den USA übliche FICO-Score (wie im Spiel) reicht von …', a:['300 bis 850','0 bis 100','1 bis 10','500 bis 1.000'], why:'Höher ist besser. In Österreich und Deutschland prüfen Banken die Bonität z. B. über Auskunfteien wie den KSV1870 oder die SCHUFA.'}},
  {q:'Paying a bill late can…', a:['Add fees and lower your credit score','Raise your credit score','Cancel the bill','Lower your interest rate'], why:'Payment history is the biggest part of most credit scores.', lvl:2,
   de:{q:'Eine Rechnung zu spät zu zahlen kann …', a:['Gebühren kosten und deiner Bonität schaden','deine Bonität verbessern','die Rechnung löschen','deinen Zinssatz senken'], why:'Pünktliches Zahlen ist einer der wichtigsten Faktoren für deine Bonität.'}},
  {q:'A higher credit score usually gets you…', a:['Lower interest rates on loans','A higher paycheck','Free money','Lower taxes'], why:'Lenders charge less interest to people who have shown they repay reliably.', lvl:2,
   de:{q:'Eine gute Bonität bringt dir meistens …', a:['Niedrigere Zinsen bei Krediten','Ein höheres Gehalt','Gratis-Geld','Weniger Steuern'], why:'Wer zuverlässig zurückzahlt, bekommt günstigere Kredite.'}}
];

const LIFE = [
  {e:'💻', title:'Laptop spill', text:'Juice all over your laptop keyboard. Repair: {cost}.', amount:-140, ins:true, lvl:1, lesson:'Big, rare costs are exactly what insurance is for.',
   de:{title:'Laptop-Unfall', text:'Saft über die Laptop-Tastatur. Reparatur: {cost}.', lesson:'Große, seltene Kosten – genau dafür gibt es Versicherungen.'}},
  {e:'🔓', title:'Bike stolen', text:'Your bike was stolen outside school. A used replacement costs {cost}.', amount:-100, ins:true, lesson:'Lock it up. Insurance turns a big loss into a small one.',
   de:{title:'Fahrrad gestohlen', text:'Dein Fahrrad wurde vor der Schule gestohlen. Ein gebrauchtes kostet {cost}.', lesson:'Gut absperren! Eine Versicherung macht aus einem großen Verlust einen kleinen.'}},
  {e:'🎓', title:'Course discount', text:'A training center offers you {$30} off your next course this week.', course:30, lesson:'Learning new skills is one of the best investments you can make.',
   de:{title:'Kurs-Rabatt', text:'Ein Bildungszentrum bietet dir diese Woche {$30} Rabatt auf deinen nächsten Kurs.', lesson:'Neue Fähigkeiten zu lernen ist eine der besten Investitionen überhaupt.'}},
  {e:'📱', title:'Cracked screen!', text:'You dropped your phone. Repair costs {cost}.', amount:-80, ins:true, lesson:'This is exactly what an emergency fund is for.',
   de:{title:'Display kaputt!', text:'Dein Handy ist runtergefallen. Die Reparatur kostet {cost}.', lesson:'Genau dafür ist ein Notgroschen da.'}},
  {e:'🎂', title:'Birthday money', text:'Your grandma sends you {$50}.', choices:[
      {label:'🏦 Put it in savings', amount:50, toSavings:true, smart:true, lesson:'Saving windfalls is a painless way to grow your goal.'},
      {label:'💵 Keep it as cash', amount:50, lesson:'Cash is flexible — just make sure it doesn’t vanish on impulse buys.'}],
   de:{title:'Geburtstagsgeld', text:'Deine Oma schickt dir {$50}.', choices:[
      {label:'🏦 Aufs Sparkonto damit', lesson:'Unerwartetes Geld zu sparen ist ein schmerzloser Weg zu deinem Ziel.'},
      {label:'💵 Als Bargeld behalten', lesson:'Bargeld ist flexibel – pass nur auf, dass es nicht für Spontankäufe verschwindet.'}]}},
  {e:'👖', title:'Laundry luck', text:'You find {gain} in an old pair of jeans.', amount:20, lesson:'Small windfalls add up — consider saving them.',
   de:{title:'Glück beim Wäschewaschen', text:'Du findest {gain} in einer alten Jeans.', lesson:'Kleine Geldsegen summieren sich – überleg, sie zu sparen.'}},
  {e:'🚲', title:'Flat tire', text:'Your bike tire pops. New tube: {cost}.', amount:-15, ins:true, lesson:'Small surprise costs happen all the time. Keep a cash cushion.',
   de:{title:'Platter Reifen', text:'Dein Fahrradreifen ist platt. Neuer Schlauch: {cost}.', lesson:'Kleine Überraschungskosten passieren ständig. Behalte einen Bargeld-Puffer.'}},
  {e:'🏆', title:'Contest winner!', text:'Your app wins a school coding contest. Prize: {gain}.', amount:100, lesson:'Skills can earn money. Learning is an investment.',
   de:{title:'Wettbewerb gewonnen!', text:'Deine App gewinnt einen Programmier-Wettbewerb in der Schule. Preis: {gain}.', lesson:'Fähigkeiten können Geld bringen. Lernen ist eine Investition.'}},
  {e:'⚠️', title:'Suspicious text', text:'“You WON a {$500} gift card! Pay {$25} shipping to claim it.”', choices:[
      {label:'Pay the {$25}', amount:-25, lesson:'It was a scam. Real prizes never ask you to pay to claim them.'},
      {label:'🗑️ Delete & block', amount:0, smart:true, lesson:'Nice! Pressure + a fee to claim a prize = scam.'}],
   de:{title:'Verdächtige SMS', text:'„Du hast einen {$500}-Gutschein GEWONNEN! Zahl {$25} Versand, um ihn zu bekommen.“', choices:[
      {label:'{$25} zahlen', lesson:'Das war Betrug. Echte Gewinne verlangen nie, dass du zuerst zahlst.'},
      {label:'🗑️ Löschen & blockieren', lesson:'Super! Druck + Gebühr für einen Gewinn = Betrug.'}]}},
  {e:'🤝', title:'Can I borrow {$40}?', text:'A friend asks to borrow {$40} until “next week”.', choices:[
      {label:'Lend {$40}', amount:-40, lend:40, lesson:'Only lend what you could afford to lose. Let’s see if they pay you back…'},
      {label:'Politely say no', amount:0, smart:true, lesson:'Saying no to lending is okay — it protects your money and the friendship.'}],
   de:{title:'Borgst du mir {$40}?', text:'Ein Freund will sich {$40} bis „nächste Woche“ ausborgen.', choices:[
      {label:'{$40} borgen', lesson:'Borg nur, was du notfalls verlieren kannst. Mal sehen, ob du es zurückbekommst …'},
      {label:'Freundlich Nein sagen', lesson:'Nein sagen ist okay – es schützt dein Geld und die Freundschaft.'}]}},
  {e:'🔁', title:'Free trial ended', text:'A “free” streaming trial auto-renewed. {cost} charged.', amount:-12, lesson:'Set a reminder to cancel free trials before they renew.',
   de:{title:'Gratis-Test vorbei', text:'Ein „gratis“ Streaming-Test hat sich automatisch verlängert. {cost} abgebucht.', lesson:'Stell dir eine Erinnerung, um Gratis-Tests rechtzeitig zu kündigen.'}},
  {e:'👟', title:'Closet clean-out', text:'You sell old sneakers online for {gain}.', amount:35, lesson:'Selling things you don’t use is free money.',
   de:{title:'Kleiderschrank ausgemistet', text:'Du verkaufst alte Sneaker online für {gain}.', lesson:'Dinge zu verkaufen, die du nicht nutzt, bringt Geld für nichts.'}},
  {e:'⏰', title:'Extra shift', text:'Your manager offers an extra shift. You earn {gain}.', amount:60, lesson:'More hours = more income. Decide in advance how much of it to save.',
   de:{title:'Extraschicht', text:'Deine Chefin bietet dir eine Extraschicht an. Du verdienst {gain}.', lesson:'Mehr Stunden = mehr Einkommen. Entscheide vorher, wie viel davon du sparst.'}},
  {e:'🏧', title:'Overdraft fee', text:'You spent more than was in your account. Bank fee: {cost}.', amount:-35, lesson:'Track your balance and turn on low-balance alerts to avoid fees.', lvl:1,
   de:{title:'Überziehungsgebühr', text:'Du hast mehr ausgegeben, als auf dem Konto war. Bankgebühr: {cost}.', lesson:'Behalte deinen Kontostand im Blick und aktiviere Warnungen bei niedrigem Guthaben.'}},
  {e:'🚌', title:'School trip', text:'The class trip costs {cost}.', amount:-45, lesson:'Known future costs? Save a little each week for them (a “sinking fund”).',
   de:{title:'Schulausflug', text:'Der Klassenausflug kostet {cost}.', lesson:'Bekannte künftige Kosten? Spar jede Woche ein bisschen dafür (eine „Rücklage“).'}},
  {e:'👛', title:'Lost wallet', text:'You lose your wallet with {cost} cash inside.', amount:-30, lesson:'Carry only the cash you need and keep cards secure.',
   de:{title:'Geldbörse verloren', text:'Du verlierst deine Geldbörse mit {cost} Bargeld darin.', lesson:'Trag nur so viel Bargeld mit, wie du brauchst, und pass auf deine Karten auf.'}},
  {e:'🧾', title:'Tax refund', text:'You get a {gain} tax refund from your summer job.', amount:40, lesson:'A refund means you paid a bit too much tax during the year.', lvl:1,
   de:{title:'Steuerausgleich', text:'Du bekommst vom Ferienjob {gain} Steuern zurück.', lesson:'Eine Rückzahlung heißt: Du hast im Jahr etwas zu viel Steuern gezahlt.'}},
  {e:'🎁', title:'Group gift', text:'Your friends chip in for a birthday gift. Your share: {cost}.', amount:-20, lesson:'Gifts are part of life — a small “gifts” line in your budget helps.',
   de:{title:'Gemeinsames Geschenk', text:'Deine Freunde legen für ein Geburtstagsgeschenk zusammen. Dein Anteil: {cost}.', lesson:'Geschenke gehören dazu – ein kleiner „Geschenke“-Posten im Budget hilft.'}},
  {e:'📈', title:'You got a raise!', text:'Your boss is impressed. Your paycheck goes up by {$20} — permanently.', raise:20, lesson:'Raises are a great moment to save a bigger share of each paycheck.',
   de:{title:'Gehaltserhöhung!', text:'Deine Chefin ist begeistert. Dein Gehalt steigt dauerhaft um {$20}.', lesson:'Eine Gehaltserhöhung ist der perfekte Moment, einen größeren Teil zu sparen.'}},
  {e:'🔌', title:'Charger broke', text:'Your laptop charger dies. Replacement: {cost}.', amount:-40, ins:true, lesson:'Things break. Emergency funds turn panic into a shrug.',
   de:{title:'Ladekabel kaputt', text:'Das Ladegerät deines Laptops gibt auf. Ersatz: {cost}.', lesson:'Dinge gehen kaputt. Ein Notgroschen macht aus Panik ein Schulterzucken.'}},
  {e:'🧹', title:'Garage sale', text:'You sell old games at a garage sale for {gain}.', amount:45, lesson:'Decluttering can pay.',
   de:{title:'Flohmarkt', text:'Du verkaufst alte Spiele am Flohmarkt für {gain}.', lesson:'Ausmisten kann sich lohnen.'}},
  {e:'💸', title:'“Get rich quick” ad', text:'An influencer sells a {$99} course promising you’ll be rich in 30 days.', choices:[
      {label:'Buy the course', amount:-99, lesson:'If it sounds too good to be true, it usually is.'},
      {label:'Scroll past', amount:0, smart:true, lesson:'Smart. Real wealth is built slowly: earn, save, invest.'}],
   de:{title:'„Schnell reich“-Werbung', text:'Ein Influencer verkauft einen {$99}-Kurs, der verspricht, dass du in 30 Tagen reich bist.', choices:[
      {label:'Kurs kaufen', lesson:'Wenn es zu gut klingt, um wahr zu sein, ist es das meistens auch.'},
      {label:'Weiterscrollen', lesson:'Klug. Echter Wohlstand entsteht langsam: verdienen, sparen, investieren.'}]}},
  {e:'🍳', title:'Cooked at home', text:'You make dinner instead of ordering takeout. You keep {gain}.', amount:25, lesson:'Small swaps save big over a year.',
   de:{title:'Selbst gekocht', text:'Du kochst selbst, statt Essen zu bestellen. Du sparst {gain}.', lesson:'Kleine Änderungen sparen übers Jahr viel.'}},
  {e:'🎟️', title:'Raffle win', text:'Your raffle ticket wins {gain}!', amount:30, lesson:'Nice luck! Luck isn’t a plan, though — budgets are.',
   de:{title:'Tombola-Gewinn', text:'Dein Los gewinnt {gain}!', lesson:'Glück gehabt! Glück ist aber kein Plan – ein Budget schon.'}},
  {e:'🦷', title:'Dentist bill', text:'A filling costs {cost} after insurance.', amount:-90, lesson:'Health costs are a classic reason to keep an emergency fund.', lvl:1,
   de:{title:'Zahnarztrechnung', text:'Eine Füllung kostet nach der Versicherung {cost}.', lesson:'Gesundheitskosten sind ein klassischer Grund für einen Notgroschen.'}},
  {e:'🚗', title:'Fender bender', text:'You bump a parked car while learning to drive. Your share: {cost}.', amount:-120, ins:true, lesson:'Insurance deductibles and emergency funds exist for moments like this.', lvl:1,
   de:{title:'Blechschaden', text:'Du streifst beim Fahrenlernen ein geparktes Auto. Dein Anteil: {cost}.', lesson:'Selbstbehalte und Notgroschen gibt es genau für solche Momente.'}},
  {e:'💳', title:'Store card offer', text:'“Open a store credit card and get 15% off your {$60} purchase today!”', lvl:2, choices:[
      {label:'Open card & buy ({$51} on credit)', debt:51, fun:1, lesson:'You saved {$9}… but now owe {$51} that grows with interest. Credit isn’t free money.'},
      {label:'No thanks', amount:0, smart:true, lesson:'Store cards often have very high interest rates. Good call.'}],
   de:{title:'Kundenkreditkarte', text:'„Hol dir unsere Kundenkreditkarte und spar heute 15 % auf deinen {$60}-Einkauf!“', choices:[
      {label:'Karte holen & kaufen ({$51} auf Kredit)', lesson:'Du hast {$9} gespart … schuldest jetzt aber {$51} mit Zinsen. Kredit ist kein Gratis-Geld.'},
      {label:'Nein danke', lesson:'Kundenkreditkarten haben oft sehr hohe Zinsen. Gute Entscheidung.'}]}},
  {e:'🛒', title:'Buy now, pay later', text:'Checkout offers to split {$80} headphones into “4 easy payments”.', lvl:2, choices:[
      {label:'Split it (+{$80} debt)', debt:80, fun:1, lesson:'Buy-now-pay-later is still debt. Missed payments bring fees and credit damage.'},
      {label:'Skip it', amount:0, smart:true, lesson:'If you can’t afford it today, splitting it up doesn’t make it affordable.'}],
   de:{title:'Jetzt kaufen, später zahlen', text:'Beim Bezahlen wird angeboten, {$80}-Kopfhörer in „4 bequeme Raten“ aufzuteilen.', choices:[
      {label:'Aufteilen (+{$80} Schulden)', lesson:'„Später zahlen“ ist trotzdem Schulden. Verpasste Raten bringen Gebühren und schaden der Bonität.'},
      {label:'Lieber nicht', lesson:'Was du dir heute nicht leisten kannst, wird durch Raten nicht leistbar.'}]}},
  {e:'🏪', title:'Payday loan ad', text:'“Need cash fast? Get {$100} now, pay back {$130} on Payday!”', lvl:2, choices:[
      {label:'Take {$100} now (+{$130} debt)', cash:100, debt:130, lesson:'That’s 30% for a couple of weeks — hundreds of percent per year. Avoid payday loans.'},
      {label:'No way', amount:0, smart:true, lesson:'Smart. Payday loans are among the most expensive debt there is.'}],
   de:{title:'Sofortkredit-Werbung', text:'„Schnell Geld gebraucht? {$100} sofort, {$130} am Zahltag zurück!“', choices:[
      {label:'{$100} nehmen (+{$130} Schulden)', lesson:'Das sind 30 % in ein paar Wochen – hunderte Prozent pro Jahr. Finger weg von solchen Krediten.'},
      {label:'Auf keinen Fall', lesson:'Klug. Solche Kurzzeitkredite gehören zu den teuersten Schulden überhaupt.'}]}},
  {e:'📊', title:'Credit report check', text:'You check your free credit report, spot an error and get it fixed.', credit:20, lvl:2, lesson:'Check your credit report regularly — errors happen and can be disputed.',
   de:{title:'Bonität geprüft', text:'Du prüfst deine Kreditauskunft, findest einen Fehler und lässt ihn korrigieren.', lesson:'Prüf deine Kreditauskunft regelmäßig – Fehler passieren und können korrigiert werden.'}}
];

const MALL = [
  {e:'👟', name:'Limited-drop sneakers', price:90,  de:{name:'Limitierte Sneaker'}},
  {e:'🎮', name:'New game + DLC', price:60,         de:{name:'Neues Game + DLC'}},
  {e:'🎤', name:'Concert tickets', price:75,        de:{name:'Konzertkarten'}},
  {e:'🧥', name:'Trendy hoodie', price:45,          de:{name:'Trendiger Hoodie'}},
  {e:'🎧', name:'Wireless headphones', price:120,   de:{name:'Kabellose Kopfhörer'}},
  {e:'🧋', name:'Bubble tea run with friends', price:12, de:{name:'Bubble Tea mit Freunden'}},
  {e:'✨', name:'In-game skin bundle', price:25,    de:{name:'In-Game-Skin-Paket'}},
  {e:'⌚', name:'Smartwatch', price:150,            de:{name:'Smartwatch'}},
  {e:'🎬', name:'Movie night out', price:20,        de:{name:'Kinoabend'}},
  {e:'🧴', name:'Skincare haul', price:40,          de:{name:'Hautpflege-Einkauf'}}
];

const TIPS = [
  {t:'<b>Pay yourself first:</b> at every Payday, plan a savings share — the 50/30/20 rule is a good start.', de:'<b>Bezahl zuerst dich selbst:</b> Plane an jedem Zahltag einen Spar-Anteil ein – die 50/30/20-Regel ist ein guter Start.'},
  {t:'<b>Compound interest:</b> savings earn 5% every Payday — and next time you earn interest on that interest.', de:'<b>Zinseszins:</b> Erspartes bringt an jedem Zahltag 5 % – und beim nächsten Mal Zinsen auf diese Zinsen.'},
  {t:'<b>Fun money is planned money:</b> treats paid from your fun money are fine. Going over it is an impulse buy.', de:'<b>Spaß-Geld ist geplantes Geld:</b> Leckereien aus dem Spaß-Geld sind okay. Alles darüber ist ein Spontankauf.'},
  {t:'<b>Debt is expensive:</b> your loan grows every Payday. Repay it in 💰 Money as soon as you can.', de:'<b>Schulden sind teuer:</b> Dein Kredit wächst an jedem Zahltag. Zahl ihn unter 💰 Geld so schnell wie möglich zurück.', lvl:2},
  {t:'<b>Credit score:</b> paying the minimum on time raises it; missing a payment drops it fast. Better score = cheaper loans.', de:'<b>Bonität:</b> Pünktliche Mindestraten verbessern sie, verpasste Raten senken sie stark. Bessere Bonität = günstigere Kredite.', lvl:2},
  {t:'<b>Inflation</b> raises prices every 5 rounds. Interest on savings helps your money keep up.', de:'<b>Inflation</b> erhöht alle 5 Runden die Preise. Zinsen auf dein Erspartes helfen, mitzuhalten.', lvl:2},
  {t:'<b>Own a full color set</b> to double customer fees — and use 🤝 Trade in 🏪 Ventures to complete one.', de:'<b>Hol dir eine ganze Farbgruppe</b>, um die Kundengebühren zu verdoppeln – mit 🤝 Tauschen unter 🏪 Unternehmen.'},
  {t:'<b>Upgrades:</b> add a ⭐ to any venture for bigger fees and income. A full set unlocks ⭐⭐ and ⭐⭐⭐.', de:'<b>Ausbauen:</b> Gib jedem Unternehmen einen ⭐ für höhere Gebühren und mehr Einkommen. Eine ganze Gruppe schaltet ⭐⭐ und ⭐⭐⭐ frei.', lvl:1},
  {t:'<b>Insurance</b> (in 💰 Money) costs a little at every Payday and covers big repair bills from Life Happens cards — you only pay the deductible.', de:'<b>Versicherung</b> (unter 💰 Geld) kostet an jedem Zahltag ein bisschen und übernimmt große Reparaturkosten von Lebenskarten – du zahlst nur den Selbstbehalt.'},
  {t:'<b>Invest in yourself:</b> a 🎓 course (in 💰 Money) raises your paycheck for the rest of the game. Early is better!', de:'<b>Investier in dich selbst:</b> Ein 🎓 Kurs (unter 💰 Geld) erhöht dein Gehalt für den Rest des Spiels. Je früher, desto besser!'},
  {t:'<b>Investing:</b> the 📈 index fund usually grows faster than savings, but it can drop. Don’t invest money you’ll need soon.', de:'<b>Investieren:</b> Der 📈 Indexfonds wächst meist schneller als Erspartes, kann aber fallen. Investier kein Geld, das du bald brauchst.'},
  {t:'<b>Wellbeing:</b> your 😊 drops at every Payday. Spend some fun money on a concert, a massage or a sports club — or you may burn out.', de:'<b>Wohlbefinden:</b> Dein 😊 sinkt an jedem Zahltag. Gib etwas Spaß-Geld für ein Konzert, eine Massage oder einen Sportverein aus – sonst brennst du vielleicht aus.'},
  {t:'<b>Gross vs. net pay:</b> on Medium and Hard, income tax is taken out of your paycheck before you can budget it.', de:'<b>Brutto und netto:</b> Auf „Mittel“ und „Schwer“ wird die Einkommensteuer vom Gehalt abgezogen, bevor du es einplanen kannst.', lvl:1},
  {t:'<b>Badges:</b> smart money moves unlock 🏅 badges. See your collection on the start screen.', de:'<b>Abzeichen:</b> Kluge Geld-Entscheidungen schalten 🏅 Abzeichen frei. Deine Sammlung siehst du auf dem Startbildschirm.'},
  {t:'<b>Keep a cash cushion.</b> Life Happens cards can hit hard when your wallet is empty.', de:'<b>Behalte einen Bargeld-Puffer.</b> Lebenskarten können hart treffen, wenn die Geldbörse leer ist.'},
  {t:'<b>Ventures are assets:</b> they pay side-hustle income every Payday, even if no one visits.', de:'<b>Unternehmen sind Vermögenswerte:</b> Sie bringen an jedem Zahltag Nebenverdienst – auch ohne Kundschaft.'},
  {t:'<b>Your goal</b> is measured by your SAVINGS balance at the end of the game.', de:'<b>Dein Ziel</b> wird am Spielende an deinem ERSPARTEN gemessen.'},
  {t:'<b>Tax Office:</b> 10% of what your ventures earned since your last visit goes to taxes. Keep some cash ready.', de:'<b>Finanzamt:</b> 10 % vom Nebenverdienst deiner Unternehmen seit dem letzten Besuch gehen an die Steuer. Halte etwas Bargeld bereit.', lvl:1},
  {t:'<b>Tap any board tile</b> to see what it does and how much it earns.', de:'<b>Tipp auf ein Feld</b>, um zu sehen, was es macht und wie viel es einbringt.'},
  {t:'<b>Trades:</b> think about what a venture will earn you, not just its price.', de:'<b>Tauschen:</b> Denk daran, was ein Unternehmen dir einbringt, nicht nur an den Preis.'}
];

/* 🎓 courses: pay once, earn a higher paycheck for the rest of the game */
const COURSES = [
  {id:'cert',  e:'🎓', name:'Online certificate', cost:80,  raise:20, lvl:0, de:{name:'Online-Zertifikat'}},
  {id:'train', e:'🛠️', name:'Job training program', cost:160, raise:35, lvl:1, needs:'cert', de:{name:'Fachausbildung'}}
];

/* 🏅 badges: earned during a game, collected in the trophy case on this device.
   lvl = lowest difficulty level where it can be earned; only = the one level where it exists */
const BADGES = [
  {id:'goal',     e:'🎯', name:'Goal Getter',     how:'Reach your savings goal.',                                   de:{name:'Ziel erreicht',      how:'Erreiche dein Sparziel.'}},
  {id:'budget',   e:'⚖️', name:'Budget Boss',     how:'Save 30% or more of your paycheck at 3 Paydays.',           de:{name:'Budget-Profi',       how:'Spar an 3 Zahltagen 30 % oder mehr deines Gehalts.'}},
  {id:'rainy',    e:'☔', name:'Rainy-Day Fund',  how:'Have savings worth at least two paychecks.',                  de:{name:'Notgroschen',        how:'Hab Erspartes im Wert von mindestens zwei Gehältern.'}},
  {id:'interest', e:'🌱', name:'Money Grows',     how:'Earn {$100} in interest in one game.',                        de:{name:'Geld wächst',        how:'Verdiene in einem Spiel {$100} an Zinsen.'}},
  {id:'willpower',e:'💪', name:'Willpower',       how:'Skip 3 impulse buys.',                                        de:{name:'Willensstark',       how:'Verzichte auf 3 Spontankäufe.'}},
  {id:'planned',  e:'🎉', name:'Planned Fun',     how:'Pay for a treat completely with fun money.',                 de:{name:'Geplanter Spaß',     how:'Bezahl etwas komplett mit Spaß-Geld.'}},
  {id:'quiz',     e:'🧠', name:'Quiz Whiz',       how:'Answer 3 Money Quiz questions correctly.',                    de:{name:'Quiz-Ass',           how:'Beantworte 3 Geld-Quiz-Fragen richtig.'}},
  {id:'smart',    e:'🕵️', name:'Smart Choice',    how:'Make the smart choice on 2 Life Happens cards.',              de:{name:'Kluge Wahl',         how:'Triff bei 2 Lebenskarten die kluge Entscheidung.'}},
  {id:'owner',    e:'🏪', name:'Business Owner',  how:'Own 3 ventures at the same time.',                            de:{name:'Unternehmer:in',     how:'Besitze 3 Unternehmen gleichzeitig.'}},
  {id:'set',      e:'🌈', name:'Set Collector',   how:'Own a full color set.',                                       de:{name:'Gruppen-Sammler',    how:'Besitze eine ganze Farbgruppe.'}},
  {id:'investor', e:'⭐', name:'Investor',        how:'Upgrade a venture.', lvl:1,                                   de:{name:'Investor:in',        how:'Bau ein Unternehmen aus.'}},
  {id:'deal',     e:'🤝', name:'Deal Maker',      how:'Complete a trade.',                                           de:{name:'Verhandlungsprofi',  how:'Schließ einen Tausch ab.'}},
  {id:'covered',  e:'🛡️', name:'Covered',         how:'Have your insurance pay for a claim.',                        de:{name:'Gut versichert',     how:'Lass deine Versicherung einen Schaden bezahlen.'}},
  {id:'learner',  e:'🎓', name:'Lifelong Learner',how:'Finish a course.',                                            de:{name:'Lernprofi',          how:'Schließ einen Kurs ab.'}},
  {id:'longterm', e:'🧘', name:'Long-Term Investor', how:'Keep at least {$50} in the index fund for 8 rounds in a row.', de:{name:'Langfristig investiert', how:'Halte 8 Runden lang mindestens {$50} im Indexfonds.'}},
  {id:'diverse',  e:'🧺', name:'Diversified',     how:'Have savings, investments and a venture at the same time.', de:{name:'Gut gestreut',     how:'Hab gleichzeitig Erspartes, Investments und ein Unternehmen.'}},
  {id:'balanced', e:'☀️', name:'Balanced Life',   how:'Keep your wellbeing at 60 or more at 4 Paydays in a row.', de:{name:'Gute Balance', how:'Halte dein Wohlbefinden an 4 Zahltagen hintereinander bei 60 oder mehr.'}},
  {id:'giver',    e:'💝', name:'Giver',           how:'Donate to a good cause.', only:0,                             de:{name:'Großes Herz',        how:'Spende für einen guten Zweck.'}},
  {id:'debtfree', e:'🏆', name:'Debt Destroyer',  how:'Pay off all your debt after borrowing.', only:2,              de:{name:'Schuldenfrei',       how:'Zahl nach einem Kredit alle Schulden zurück.'}},
  {id:'credit',   e:'📈', name:'Credit Star',     how:'Reach a credit score of 750.', only:2,                        de:{name:'Bonitäts-Star',      how:'Erreiche eine Bonität von 750.'}},
  {id:'winner',   e:'🥇', name:'Champion',        how:'Win a game.',                                                 de:{name:'Champion',           how:'Gewinne ein Spiel.'}}
];

/* 📈 the stock market: prices move once per round */
const MARKET = [
  {id:'idx', e:'📊', name:'Index fund', color:'#2ec4b6', lvl:0, sub:'Hundreds of companies in one fund: smaller ups and downs, steady growth over time.',
   de:{name:'Indexfonds (ETF)', sub:'Hunderte Firmen in einem Fonds: kleinere Schwankungen, stetiges Wachstum über die Zeit.'}},
  {id:'stk', e:'🚀', name:'TrendTech stock', color:'#f4a261', lvl:1, sub:'One single company: big swings. It can soar — or crash.',
   de:{name:'TrendTech-Aktie', sub:'Eine einzige Firma: große Schwankungen. Sie kann abheben – oder abstürzen.'}}
];
const DIVIDEND = 0.03, MKT_START = 100;

/* 🧭 first-game guide: short tips that point at the right place the first time something happens */
const GUIDE_STEPS = {
  welcome:{en:'<b>Welcome to Money Moves!</b> These cards show how every player is doing — tap one to see everything. Highest score at the end wins.', de:'<b>Willkommen bei Money Moves!</b> Diese Karten zeigen, wie es allen geht – tipp auf eine, um alles zu sehen. Die meisten Punkte am Ende gewinnen.'},
  roll:{en:'Your turn! Tap <b>🎲 Roll</b> to move around the board.', de:'Du bist dran! Tipp auf <b>🎲 Würfeln</b>, um übers Spielbrett zu ziehen.'},
  venture:{en:'This venture is for sale. Others pay you a fee when they land here, and it earns income at every Payday. Buying is investing!', de:'Dieses Unternehmen ist zu verkaufen. Wer hier landet, zahlt dir eine Gebühr, und es bringt an jedem Zahltag Einkommen. Kaufen heißt investieren!'},
  manage:{en:'Now you can open <b>💰 Money</b> (save, invest, insurance, courses) or <b>🏪 Ventures</b>. When you’re done, tap <b>End turn</b>.', de:'Jetzt kannst du <b>💰 Geld</b> (sparen, investieren, Versicherung, Kurse) oder <b>🏪 Unternehmen</b> öffnen. Wenn du fertig bist, tipp auf <b>Zug beenden</b>.'},
  tile:{en:'Tip: tap any tile on the board to see what it does and what it earns.', de:'Tipp: Tipp auf ein Feld, um zu sehen, was es macht und was es einbringt.'},
  budget:{en:'<b>Payday!</b> Split your paycheck: needs &amp; bills stay as cash, wants become fun money, the rest is saved. Not sure? Tap <b>50/30/20</b>.', de:'<b>Zahltag!</b> Teil dein Gehalt auf: Bedürfnisse &amp; Rechnungen bleiben Bargeld, Wünsche werden Spaß-Geld, der Rest wird gespart. Unsicher? Tipp auf <b>50/30/20</b>.'},
  goal:{en:'This bar is your savings goal. Reach it by the end of the game for a bonus.', de:'Dieser Balken ist dein Sparziel. Erreichst du es bis zum Spielende, gibt es einen Bonus.'},
  market:{en:'The stock market moves every round. Tap here to see prices — or invest under 💰 Money.', de:'Die Börse bewegt sich jede Runde. Tipp hier, um die Kurse zu sehen – investieren kannst du unter 💰 Geld.'},
  wellbeing:{en:'Your 😊 wellbeing is getting low. Spend some fun money on an activity in 💰 Money — a sports club, a concert or a massage — or you may burn out.', de:'Dein 😊 Wohlbefinden wird niedrig. Gib unter 💰 Geld etwas Spaß-Geld für eine Aktivität aus – Sportverein, Konzert oder Massage –, sonst brennst du vielleicht aus.'},
  trade:{en:'You own 2 or more ventures. Complete a color set with <b>🤝 Trade</b> in 🏪 Ventures — full sets double your fees.', de:'Du besitzt 2 oder mehr Unternehmen. Vervollständige eine Farbgruppe mit <b>🤝 Tauschen</b> unter 🏪 Unternehmen – ganze Gruppen verdoppeln deine Gebühren.'}
};

/* 😊 wellbeing: it drops a little at every Payday; time off and experiences bring it back up */
const WELLBEING = [
  {id:'park',    e:'🌳', name:'Park day with friends',      cost:0,   gain:5,  free:true, de:{name:'Parktag mit Freunden'}},
  {id:'culture', e:'🎭', name:'Concert, theatre or museum', cost:30,  gain:12, de:{name:'Konzert, Theater oder Museum'}},
  {id:'massage', e:'💆', name:'Massage',                    cost:40,  gain:15, de:{name:'Massage'}},
  {id:'retreat', e:'🏞️', name:'Weekend retreat',            cost:110, gain:35, de:{name:'Wochenend-Auszeit'}}
];
const CLUB = {e:'⚽', name:'Sports club', fee:20, gain:7, de:{name:'Sportverein'}};
const WB_START = 60, WB_BURNOUT = 15, WB_DECAY = [10, 12, 14];   // decay per Payday on Easy / Medium / Hard
const TAX_RATE = 0.10;
