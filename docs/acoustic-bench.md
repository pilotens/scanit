# Ljudlabb 1.4.1

## Vad kontrollen visar

AUTO använder en kod med fyra pulser och tre tysta intervall per block. Både 1 och 3 kHz måste detekteras vid samma tidsjustering. Två 14 kHz-block med olika mönster måste sedan klara testet. En kontroll letar efter 14 kHz när bara låg frekvens sänds. En träff där underkänner försöket. Gränserna är experimentella. De anger ingen fysisk ljudnivå.

Riktiga högtalar- och mikrofonsignaler kan innehålla direktljud, överföring genom telefonen och reflektioner i rummet. Resultatet visar mottagna toner. Varken tid till närmaste organ, blodflöde, kroppsbilder eller medicinska slutsatser kan härledas ur denna kontroll.

## Kontroll på en fysisk telefon

1. Använd en tyst plats, ett bord och ett föremål. Välj låg systemvolym. Koppla bort hörlurar och externa ljudenheter. Undvik kontakt med kroppen. Håll avstånd till öron och djur. Avbryt vid obehag.
2. Kör det tysta självtestet. Det använder syntetiska data och ber inte om mikrofonåtkomst.
3. Kör högtalartestet utan mikrofon och registrera om du hörde de två 1 kHz-tonerna.
4. Välj AUTO A. Starta mikrofonen och tryck på uppspelningsknappen. Ange efteråt om referenstonerna hördes. Välj metod B och upprepa vid samma volym och placering. Upprepa båda metoderna tre gånger. Spara hela testserien utan råljud.
5. Kontrollera varje försök separat. En stark kandidat för fungerande ljudväg kräver två godkända referenser, negativ kontroll, båda högfrekvensblocken, bekräftat uppspelningsslut och överensstämmande lyssningsobservation. En saknad kontroll får aldrig tolkas som en godkänd kontroll. Jämför Safari och Brave separat. Använd iOS-prototypen för att verifiera fysisk in- och utgång när webbläsaren ger oklara resultat.
6. Avbryt ett test, byt flik och neka åtkomst i var sitt försök. Inget sådant försök får ge en delningsbar ny mätning. Tidigare sparad fil visas som skrivskyddad. Kontrollera att telefonen släpper mikrofonen.
7. Om telefonen uttryckligen bekräftar att ekosläckning, brusreducering och automatisk nivåreglering är avstängda kan du jämföra tre mätningar över fri yta med tre mätningar mot ett stillastående föremål. Håll telefon, rum och systemvolym oförändrade. Minst 32 av 40 stabila pulser krävs. Kör även en kontrollserie med oförändrad testyta i båda grupperna. Ett ändrat svar kan ha flera orsaker. Det bekräftar inte avstånd eller ett isolerat eko.

## Felsökning

| Observation | Tolkning |
| --- | --- |
| Högtalaren hörs men AUTO saknar referenser | Kontrollera A och B separat. Uppspelning, ljudväg och mikrofonbehandling återstår att skilja åt. |
| Bara en referens | Delvis detektion. Ingen högfrekvent slutsats. |
| Båda referenserna men ingen 14 kHz-kandidat | Lågfrekvenskedjan gav svar. Högfrekvensen är fortfarande obekräftad. |
| Okända ljudinställningar | Webbläsaren har inte bekräftat samtliga tre inställningar. Föremålsjämförelsen spärras. |
| Avbrott eller saknat uppspelningsslut | Försöket kasseras och ingen tidigare mätning väljs automatiskt. |

## Numeriska kontroller

Kör `npm run mvp:check`. GitHub Actions på Ubuntu kör också Chrome med en oberoende syntetisk mikrofon. Den ska inte ge en positiv detektion. Ett andra test kopplar både uppspelad WAV och Web Audio till en virtuell mikrofon i Chromium och WebKit. Båda referenserna och 14 kHz ska då detekteras. Kör `npx playwright install chromium` och `npm run test:browser` för ett lokalt webbläsartest. Med WebKit installerat kan `SCANIT_WEBKIT=1 npm run test:browser` användas för gränssnitt, filimport och digital återkoppling. Syntetiska tester och datorwebbläsare verifierar inte en fysisk iPhone.

Den valfria WAV-importen stöder mono PCM16 upp till 8 MiB. [Forskargruppens exempelfil](https://github.com/Phonotonos/Phonotonos/blob/main/DataExample/sample.wav) ingår inte i repot. Algoritmen kontrollerar 21 kHz-bärvågen. Fasanalysen filtrerar bort svaga fönster, beräknar en lokal trend och skattar en skenbar frekvensförskjutning. En separat simulering jämför ett adaptivt filter mot en känd störreferens. Telefonens inspelning saknar en sådan oberoende referens och filtret tillämpas därför inte på den. Det här är ingen reproduktion av forskargruppens fullständiga Dopplermetod.

## Lagring

Tekniska värden från den senaste aktiva mätningen sparas i webbläsarens lokala lagring om den är tillgänglig. Råljudet hålls i arbetsminnet och lämnar appen bara vid aktiv export. En session omfattar högst 12 mätningar och 28 MiB okomprimerade sampel. Rensa inspelningar i ljudlabbet och sparade data i appens inställningar. Exporterade filer på telefonen påverkas inte.
