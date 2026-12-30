/**
 * Prepzy design configuration — the single source of truth for the application's styling.
 *
 * Edit this file to change colours, typography, spacing, themes or any component's look.
 * Then run `npm run tokens` (also runs automatically before dev/build/storybook).
 *
 * How values work:
 *   - Colour props accept a semantic name ('brand', 'foreground-muted'), a palette step ('brand.700')
 *     or a raw CSS colour ('#fff', 'transparent').
 *   - radius / shadow / fontSize / fontFamily / fontWeight / spacing props accept a token name from
 *     `tokens` ('md', 'card') or a raw CSS value ('10px').
 *   - A value that looks like a token name but doesn't exist fails generation, so typos are caught.
 *
 * Adding things:
 *   - New colour / font size / radius / shadow: add it under `tokens`. It becomes a Tailwind utility too
 *     (tokens.colors.brand[800] → `bg-brand-800`, semantic 'highlight' → `bg-highlight`,
 *     fontSizes.hero → `text-hero`, radius['2xl'] → `rounded-2xl`, shadows.pop → `shadow-pop`).
 *     Only colours defined here exist: Tailwind's default palette (bg-red-500 …) is switched off.
 *   - New theme: add an entry under `themes`; apply it with `data-theme="<name>"` on any element.
 *   - New component variant: add it under `components.<name>.variants`; the component accepts it
 *     as a prop immediately (fully typed), no component code changes needed.
 *   - New component: add `components.<name>` here, then create the React component that uses it.
 *
 * Values marked "proposed" are not from the current brand and need the designer's confirmation.
 */
import { defineDesignConfig } from './src/config/schema.ts';

export const designConfig = defineDesignConfig({
  tokens: {
    colors: {
      brand: {
        25: '#F8F7FF', // study plan / diagnostic: page background
        50: '#F5F3FF',
        75: '#EDEBFA', // dashboard: plan card, chips, light chart bars, active rail item
        100: '#E8E5F9',
        125: '#F3F0FF', // study plan / diagnostic: back buttons, selected rows
        150: '#DBDAF1', // dashboard: chip borders, progress tracks
        175: '#E3E1F4', // study plan / diagnostic: row borders, progress tracks
        200: '#D4CEFB',
        300: '#C9C3ED', // dashboard: decorative dots, hover borders
        400: '#6A5FD0', // dashboard: concept-card gradient top
        450: '#5346B8', // dashboard: raised "Ask" button / CTA gradient top
        500: '#554CA3', // gradient start (auth hero)
        600: '#4C41A2',
        700: '#3D348B',
        800: '#2F2878', // gradient middle (auth hero)
        900: '#241C62', // refer & earn: banner gradient end
        950: '#1A1240', // headings on auth screens
      },
      neutral: {
        0: '#FFFFFF',
        50: '#F8F8FC',
        100: '#F3F4F6', // learn / notes: chip and track backgrounds
        120: '#F1F5F9', // exam palette: not visited
        130: '#ECEFF5', // diagnostic evaluating: "Did you know?" icon tile
        250: '#E2E8F0', // exam palette: not visited border
        150: '#E6E6F0', // auth dividers / outlines
        200: '#E4E7EC', // proposed: default border
        300: '#D1D5DB', // notes: "not started" dot
        350: '#9CA3AF', // learn / notes: captions, chevrons
        400: '#9090B0', // small caps labels
        500: '#64748B',
        550: '#6B7280', // learn / notes: secondary text
        600: '#4A5565',
        625: '#606060', // course assessment page: detail labels
        450: '#8D8D8D', // dashboard: chart captions
        475: '#767676', // course assessment page: grade note
        650: '#44446A', // auth body text
        700: '#364153',
        800: '#1E2939',
        850: '#353535', // dashboard: section headings
        900: '#1E1E1E',
        950: '#101828',
      },
      accent: {
        50: '#FFF6EB',
        100: '#FFE9CC', // chart: last attempt
        250: '#FFC740', // refer & earn: coin face, copy link
        300: '#FFBD6E', // "Start solving" gradient top
        400: '#FFAA3E',
        500: '#FF8C00',
        600: '#D19A03', // gold stat values
        700: '#E8802F', // "Start solving" gradient bottom
        800: '#8A4B00', // learn: "In progress" pill text
      },
      info: {
        50: '#E3EDFC',
        25: '#F6F9FE', // board exam player: status tiles, question header
        100: '#D0E1FB', // course assessment page: set switcher outline
        150: '#B5D0F7', // course assessment page: unselected set
        200: '#91B1FA', // "no plan for this exam" modal: sparkles
        400: '#4285F4', // course progress gradient end
        600: '#1363DF',
        650: '#3367D6', // "no plan for this exam" modal: Upgrade Now hover
        700: '#1158C5', // board exam player: section pills, Save & Next
      },
      // Dark "Ask Socrates" card (NEET dashboard).
      night: {
        700: '#2C2359',
        800: '#171029',
        900: '#0C0918',
        950: '#0A0A0D', // learn: video player backdrop
      },
      // Lecture video player (previous app's LectureVideoPlayer): stage, scrims, centre icon, menus.
      player: {
        stage: '#0A0A0D', // frame behind the 16:9 stage
        ink: '#000000', // video letterbox, scrims, menus, duration pill
        accent: '#4338CA', // centre play / pause / replay icon, "Try again"
        active: '#A5B4FC', // selected language in the menu
      },
      // proposed status colours
      success: {
        50: '#ECFDF3',
        100: '#DCFCE7',
        300: '#32D583',
        350: '#25D366',
        400: '#22C55E',
        450: '#2FA36B',
        500: '#10B981',
        550: '#0FB503',
        600: '#039855',
        700: '#16A34A',
      }, // 550: course assessment page marks
      warning: { 50: '#FFFAEB', 100: '#FDE7D9', 500: '#EA580C', 600: '#DC6803', 700: '#B54708' },
      danger: { 25: '#FDECEC', 50: '#FEF3F2', 400: '#F97066', 450: '#E5484D', 600: '#D92D20' }, // 25/450: exam review incorrect
      // Board learn / notes pages (chapter, lecture, PYQ and NCERT screens of the previous app).
      learn: {
        ink: '#1C1B2E', // titles
        muted: '#6E6E80', // secondary text
        faint: '#A3A3B2', // empty chapter rows
        handle: '#DCDBE5', // drawer grab handle
        line: '#ECEBF2', // card borders, skeleton bars
        'line-strong': '#E2E0EE', // pill outlines
        card: '#ECECF3', // lesson card border
        soft: '#F1F0F7', // skeletons, number chips
        hover: '#F7F7FA', // row hover, empty boxes
        track: '#ECEAF8', // tab track, banner
        chip: '#EEEDF5', // filter track
        'quiz-soft': '#FFF4E5', // assessment icon tile
        quiz: '#C97A1A', // assessment label
        'ok-soft': '#EAF7EE', // correct option
        'ok-line': '#BFE5CA',
        ok: '#1E7B3A',
        notes: '#F1F0F9', // notes "example" box
      },
      // plans, checkout, billing and the post-signup welcome screen (previous app's purchase pages)
      plan: {
        ink: '#16162E',
        deep: '#251C51',
        violet: '#4B3BA0',
        'violet-deep': '#2E2270',
        navy: '#2E2C6E',
        muted: '#7A7694',
        label: '#8B86B0',
        strike: '#A6A2BC',
        line: '#EBE9F4',
        'line-strong': '#DAD4F0',
        tile: '#F4F3FA',
        'tile-active': '#F5F4FB',
        chip: '#EFECFA',
        gold: '#F5A63C',
        save: '#1F9D63',
        'save-light': '#63D79F',
        'save-deep': '#1F7A4F',
        'save-soft': '#F1F9F4',
        'save-line': '#BFE6CE',
        'card-from': '#1E1450',
        'card-to': '#463699',
        head: '#F3F2FA',
        'head-hl': '#DCD8EC',
        section: '#F8F7FC',
        'section-hl': '#EEECF6',
        'body-hl': '#F1F0F8',
        divider: '#DEDAF0',
        night: '#1B1440',
        'night-panel': '#15102F',
        'night-head': '#100C26',
        'night-text': '#A9A3C8',
        'night-label': '#8A84AD',
        ok: '#3EA455',
        'ok-text': '#6EE7A0',
        fail: '#E23B26',
        'fail-text': '#F0654F',
        pending: '#F3B740',
        warm: '#FFFAF2',
        'warm-line': '#F3E4CC',
        'warm-text': '#8A6A38',
        error: '#C0563C',
        rose: '#E11D48',
        'rose-soft': '#FEF5F5',
        'rose-line': '#F3C2C2',
        'rose-text': '#8A5252',
        'rose-deep': '#B91C1C',
        red: '#DC2626',
        'red-line': '#FCA5A5',
        amber: '#E0A020',
        'amber-line': '#F3D08A',
        'green-line': '#86EFAC',
        alert: '#E5484D',
        'alert-soft': '#FDECEC',
        'alert-line': '#F5B8B8',
        extend: '#1F9254',
        'extend-soft': '#E3F5EA',
        'extend-line': '#B8E6CC',
        receipt: '#F4F3F9',
        panel: '#FAFAFD',
        'panel-line': '#ECECF4',
        page: '#F6F6FB',
        paid: '#1E9E4F',
        'paid-soft': '#EAFBF1',
        'paid-line': '#34C759',
        refund: '#B4690E',
        'refund-soft': '#FFF3E0',
        cbse: '#1F2937',
        expired: '#EF4444',
        'expired-soft': '#FEF2F2',
        'expired-line': '#FBD0D0',
        'renew-text': '#016630',
        'renew-soft': '#F0FDF4',
        'renew-line': '#B9F8CF',
        history: '#F9FAFB',
        'history-line': '#EAEAF6',
        welcome: '#F6F7FB',
        'ring-1': '#ECEAF9',
        'ring-2': '#DEDAF2',
        'ring-3': '#DFF5E1',
        check: '#1E7A45',
        fresh: '#12A150',
        tab: '#EDEBFB',
        'tab-text': '#6B6B95',
        input: '#F8F7FC',
        'input-line': '#E2DDEF',
        'ok-soft': '#EAF7EE',
        'ok-line': '#B7E4C7',
        'err-line': '#F0B4B4',
        'err-text': '#C92A2A',
        applied: '#128554',
        'table-line': '#E7E2D9',
        'table-head': '#FAF9F6',
        'table-row': '#EEEAE4',
        'table-text': '#292442',
        'table-label': '#5B566E',
        'table-note': '#777386',
        'table-topper': '#423A9B',
      },
      // Schools (teacher) portal, ported from the previous app's schools pages.
      schools: {
        'login-to': '#6C63C0', // login gradient end
        peach: '#F6A65C', // "N Students" pill
        orange: '#F6A635', // doubts card, chart colour
        hours: '#F09241', // learning hours, doubts counts
        green: '#348B3E', // stat values
        pink: '#EC4899', // student avatar
        bar: '#8884D8', // weekly time chart bars
        violet: '#9F77DD', // chart colour
        chip: '#ECFDF5', // student chips
        line: '#E5E7EB', // card borders
        faint: '#F9FAFB', // chapter chips
        muted: '#667085', // dropdown email
        menu: '#EAEAF6', // dropdown / drawer borders
        logout: '#DC2626',
        'logout-soft': '#FFF1F1',
        'logout-line': '#FFD5D5',
        error: '#FF0101', // login error box
      },
      // Doubt solver (Socrates) and Atlas chat.
      // NEET dashboard "Today's DPP" card (previous app's DailyDPPCard).
      dpp: {
        card: '#F7F7FB', // card background
        glow: '#6A5FC3', // pencil circle gradient end
        title: '#0F172A', // "Today's DPP"
        muted: '#64748B', // "Day n", "Questions answered"
        count: '#94A3B8', // "3 / 20"
        track: '#E2E8F0', // progress track
        timer: '#EA580C', // timer icon tile, digits, progress fill (50%)
        'timer-soft': '#FDE7D9', // timer pill
        left: '#F26419', // "Left" (80%)
        done: '#16A34A', // "Attempted"
        'done-soft': '#DCFCE7',
        chip: '#ECEAFB', // subject chips
        dot: '#C9C3ED', // decorative dots
        hover: '#332B75', // Start Now: hover
        active: '#2A2361', // Start Now: pressed
      },
      // Board custom test: "Test Generated Successfully!" modal (previous app's CustomExamCreationSuccessModal).
      generated: {
        deep: '#2C2564', // header gradient end
        ring: '#6158B1', // icon circles on the purple
        tint: '#F3E8FF', // header subtitle
        line: '#ECEAF5', // summary card border
        soft: '#F9F8FC', // summary card background
        label: '#6A7282', // small labels
        primary: '#4F4793', // difficulty pill, Take Test Now
        count: '#443E7B', // topics count
        chip: '#F2F1F8', // topics icon circle
        hint: '#E9D5FF', // Take Test Now subtitle
        border: '#EBEAF5', // Save for Later border
        scrim: '#000000', // backdrop behind the modal (30%, blurred)
      },
      // Dashboard diagnostic journey card (previous app's DiagnosticCardArt + MobileNotebookCard).
      journey: {
        paper: '#E7E5F5', // ruled lines, back clipboard sheet
        ink: '#FF9A1A', // margin line, underline, ticks, sparkles
        check: '#E0DEF3', // clipboard answer bars
        clip: '#9790D5', // clipboard clip, star doodle
        hole: '#F1F1F8', // binder holes
        'hole-ring': '#EEECF8', // binder hole outline
        doodle: '#DCDAF1', // zig-zag doodles
        star: '#BAB5E3', // star doodle, jelly bean
        border: '#F1F0F9', // card outline
        rule: '#E7E6F5', // slim card B: doodle strokes
        warm: '#FFE2BD', // slim cards: amber scribbles
        'warm-soft': '#FFF4E6', // slim card B: pale amber shapes
        range: '#474747', // weekly progress: date range
        line: '#DBDBF0', // weekly progress: card border
        tile: '#EAE9F7', // weekly progress: day tile border
      },
      // Prepzy Advantage dashboard: welcome banner and "Your subjects" cards (Figma 01.1).
      advantage: {
        ring: '#4D4772', // welcome banner: binder rings
        'card-line': '#ECEAF4', // subject card border
        meta: '#6E7085', // subject card: "N Books · N Chapters"
        'panel-from': '#F6F5FE', // subject without its own art: panel gradient top
        'panel-to': '#ECE9FC', // … and bottom
        // My Books (Figma 03.1)
        'library-line': '#FFF2E0', // "Your study library" card border
        'library-rule': '#FFEDD6', // … its ruled lines and margin line
        'book-line': '#FFFBF5', // book card border
        'book-title': '#363636', // book title
        tag: '#F5F5F5', // continue learning: class tag; chapters: "Not started" tag and number
        hint: '#BDB8E5', // chapters: handwritten "Explore Chapters"
        'step-idle': '#CFCFCF', // chapters: dashed border of a step not reached
        'chapter-shade': '#2E2670', // notes: chapter card's bottom shade (used at 85%)
        // Workbook written answer box (Figma 16.1 / 16.2)
        wave: '#8981D0', // voice answer: waveform bars
        'alert-soft': '#FFF5F5', // "Microphone access is blocked" banner
        divider: '#F4F3F8', // answer box: line above the bottom bar
        // Progress (Figma 14.2)
        'chip-warm': '#FFF3E2', // subject accuracy chip, streak nudge
        // Phone bottom bar (Figma Web + Responsive 650:1035)
        'nav-line': '#EFEEF5', // bar top border
        'tab-idle': '#8C8CA1', // tab icon and label not selected
        'socrates-tile-from': '#FFF8ED', // Socrates tab tile gradient top
        'socrates-tile-to': '#FFE1AE', // … and bottom
        'socrates-tile-line': '#F6DDB0', // … border
      },
      // Prepzy Advantage · Ask Socrates (Figma 13.1–13.10).
      ask: {
        line: '#DDDBF0', // question box and chapter chip border
        placeholder: '#9A9CAA', // input placeholder, chip ×, time under a message, list day headings
        'send-off': '#E4E1F6', // send button with nothing to send
        'tile-green': '#E6F6EE', // starter card: "Solve a numerical" icon tile
        'tile-orange': '#FFEBD0', // starter card: "Snap a question" icon tile
        thumb: '#F2EFE7', // photo thumbnail backdrop
        'error-line': '#F5C2C2', // "Couldn't add this photo" card and its Try again button
        'error-text': '#B43333', // … its title and Try again
        red: '#D14343', // PDF badge, recording dot, Stop
        veil: 'rgba(255, 255, 255, 0.55)', // uploading photo veil
        scrim: 'rgba(30, 30, 30, 0.4)', // behind the "Your doubts" drawer
      },
      // Prepzy Advantage dashboard: Concept spotlight card (Figma 01.2–01.6).
      spotlight: {
        // Card border: 135deg gradient, lavender top-left → warm yellow along bottom-left / top-right → clear.
        'line-from': '#E3E1F4',
        'line-mid': '#FFEDD6',
        'line-to': 'rgba(255, 255, 255, 0.05)',
        tile: '#F1F0F9', // header icon tile, option letter tile, option and Back button borders
        track: '#EAE9F7', // step progress: steps not reached
        panel: '#EEECFB', // illustration panel
        caption: '#A8A8A8', // "Step 1 of 3 · Try it"
        body: '#4A4A4A', // prompt / question
        muted: '#858585', // explanation, options, examples
        text: '#606060', // "Remember in one line" sentence
        'correct-soft': '#EEFCF3', // chosen correct option
        wrong: '#FF0000', // chosen wrong option, its feedback
        'wrong-soft': '#FFEBEB', // chosen wrong option
      },
      // Dashboard welcome / plan card, half form (previous app's WelcomeCard + WelcomeCardArt tones).
      welcome: {
        pink: '#FFEBEB', // last-day card
        alert: '#EF4444', // last-day pill
        muted: '#94A3B8', // subline on the purple card
        ended: '#FF0000', // "plan ended" pill fill (20%)
        'ended-line': '#F00000', // "plan ended" pill border (26%)
      },
      // NEET (competitive) sidebar (Figma "Sidebar" 823:18189).
      rail: {
        line: '#EAEAF6', // sidebar right border
        active: '#F1F0F9', // active item background
        'active-line': '#DDDBF0', // active item border
        'active-text': '#2D2A6E', // active item label
        text: '#82828C', // item labels
        icon: '#B3B5B6', // item icons
      },
      // CUET: dashboard, Daily DPPs page, phone tab bar and subject colours.
      cuet: {
        'welcome-to': '#2F286C', // welcome card gradient end
        'socrates-to': '#221D4E', // Ask Socrates card gradient end
        'socrates-tag': '#FFCB8A', // "Step-by-step tutor"
        paper: '#FFFCF4', // DPP card
        'paper-line': '#F1E7CC', // DPP card border
        'pill-line': '#EFE7D2', // "8 Qs | No timer" pill
        text: '#4A4A4A', // DPP card sentence
        note: '#FFF3BF', // sticky note
        'note-ink': '#6B5A2E', // "2 / 6 done", chapter names
        'note-fold': '#F7E39A', // folded corner
        paused: '#8A4B00', // "Paused · Q 6 of 8"
        done: '#15803D', // done tick and score
        track: '#F1F0F5', // subject card progress track
        chip: '#F1F0F9', // "Daily practice" chip, active tab, More sheet icon tiles
        panel: '#F7F6FD', // DPP page: chapter / questions boxes, calendar days
        muted: '#858585', // DPP page: chapter after the subject, "8 questions", idle tabs
        divider: '#F0EFF6', // calendar legend line, More sheet rows
        half: '#8981D0', // calendar: half done
        future: '#C9C7D6', // calendar: days still to come
        ring: '#A3A3AD', // calendar legend: not started
        'check-line': '#BDB8E5', // DPP page art: empty checkbox
        'paper-track': '#EFE8D6', // phone DPP card: progress track
        formula: '#D9C9A0', // phone DPP card: "a² + b² = c²"
        grabber: '#DAD7EF', // More sheet handle
        scrim: '#14112D', // More sheet backdrop (at 55%)
        'nav-line': '#EFEEF6', // tab bar top border
        'tab-socrates': '#584DBC', // tab bar: Socrates circle gradient start
        'done-ink': '#1E7A52', // DPP page: "Done · 7/8"
        // Subject colour: DPP badge letter and progress fill; -tint: the badge and DPP header behind it.
        english: '#C2603F',
        hindi: '#B03A64',
        gat: '#9A6A12',
        physics: '#3D348B',
        chemistry: '#1E7A52',
        maths: '#584DBC',
        biology: '#2E8B57',
        accountancy: '#3B5BA9',
        'business-studies': '#B9671C',
        economics: '#1F7F78',
        history: '#8A5A2B',
        'political-science': '#4A42A0',
        geography: '#2A6F97',
        sociology: '#A3456A',
        'english-tint': '#FDE7E0',
        'hindi-tint': '#FCE8EF',
        'gat-tint': '#FDF0D6',
        'physics-tint': '#ECEAFB',
        'chemistry-tint': '#E3F4EC',
        'maths-tint': '#EFEEFB',
        'biology-tint': '#E3F4EA',
        'accountancy-tint': '#E8EEFB',
        'business-studies-tint': '#FFEEDC',
        'economics-tint': '#E2F3F1',
        'history-tint': '#F6ECDF',
        'political-science-tint': '#ECEAFB',
        'geography-tint': '#E3F0F8',
        'sociology-tint': '#FBE6ED',
      },
      socrates: {
        page: '#F5F4FA', // solver page background
        ink: '#241D52', // headings
        text: '#1F1A4D', // chat text
        body: '#4A4856', // subject name
        muted: '#6E6B7B', // secondary text
        faint: '#9A98A8', // captions, chevrons
        line: '#E4E0F0', // card borders
        divider: '#EEEDF4', // panel dividers
        chip: '#ECE9FB', // tags, skeletons
        'chip-hover': '#E2DDF8',
        soft: '#F3F1FB', // faint skeletons, panels
        dot: '#D6D2EA', // carousel dots
        gold: '#8A5A12', // selected subject
        error: '#C8352B',
        'panel-from': '#F3F0FD', // character panel gradient
        'panel-to': '#E2DBF8',
        overlay: '#1F1A4D', // drawer overlay
        cover: '#B9B8C2', // book page edges
        'cover-soft': '#ECECEF',
      },
      // Live voice talk (Atlas / lecture tutor / Vedica): talk screen, mini bar, mic sheet, summary.
      voice: {
        ink: '#23213A', // text
        muted: '#5E5A78', // helper text
        faint: '#6E6A8A', // captions
        light: '#EDE9FE', // idle bars, borders, word highlight
        soft: '#F5F3FF', // tutor tiles, control buttons
        page: '#F8F9FA', // checklist / hint pill
        line: '#E4DEFC', // language pill border
        'line-hover': '#D4CBFA',
        radio: '#D9D4EC', // unselected language radio
        amber: '#FFAA3E', // student speaking
        'amber-soft': '#FEF3E7',
        'amber-text': '#7A4A0B',
        ok: '#10B981',
        'ok-light': '#34D399',
        'ok-soft': '#ECFDF5',
        'ok-hover': '#D1FAE5',
        'muted-bg': '#E5E7EB', // muted badge
        danger: '#EF4444', // hang up
        'danger-soft': '#FEF2F2',
        // Vedica "Talk live" buttons (indigo → violet)
        indigo: '#4F46E5',
        'indigo-hover': '#4338CA',
        violet: '#7C3AED',
        'violet-hover': '#6D28D9',
        'indigo-soft': '#EEF2FF',
        'indigo-line': '#E0E7FF',
      },
      // Partners (affiliate) portal: sign-in / sign-up screens and the partner dashboard shell.
      partner: {
        hero: '#453AA0', // brand panel gradient start
        'hero-text': '#D5CFF0',
        'hero-label': '#C8C2EC',
        gold: '#F5B301',
        'gold-hover': '#E5A700',
        warm: '#FBF9F4', // mobile page
        page: '#FBFAFF',
        ink: '#241D52',
        muted: '#6B6B80',
        hover: '#332B75',
        input: '#F8F7FC',
        'input-line': '#E2DDEF',
        placeholder: '#9A97A8',
        error: '#EF4444',
        line: '#E9E7F2',
        tile: '#EDE9FE',
        chip: '#EDEAFB',
        'chip-hover': '#E2DDF7',
        'chip-line': '#DCD9F0',
        'chip-text': '#4A4466',
        disabled: '#CFCAE4',
        mint: '#8EE6B8',
        'mint-soft': '#E8F6EE',
        green: '#128554',
        body: '#4A4856',
        night: '#1A1A2E',
        saffron: '#FF9933',
        'india-green': '#138808',
        canvas: '#FAFAFC', // dashboard page
        rule: '#ECE9F6', // shell borders, stepper track
        border: '#F2F2F2', // dashboard cards
        label: '#7A7690',
        grey: '#8B8B9E',
        nav: '#3A3560',
        icon: '#8B85B8',
        'body-soft': '#5A5580',
        loading: '#EEECF6',
        'card-from': '#4A3FA0',
        'orange-hover': '#F1971F',
        'orange-soft': '#FFF8EC',
        'wa-soft': '#F0FBF3',
        'avatar-from': '#FFD9A1',
        'avatar-to': '#F6A94B',
        amber: '#9A5B00',
        'amber-soft': '#FEF3E7',
        'amber-line': '#F6DCAE',
        'amber-chip': '#F0CFA0',
        'amber-tile': '#FCE4C0',
        ok: '#047857',
        'ok-soft': '#ECFDF5',
        'ok-line': '#BBF0D8',
        'ok-tile': '#D6F5E6',
        red: '#B91C1C',
        'red-soft': '#FEECEC',
        'red-line': '#F6C6C6',
        'red-tile': '#FBD8D8',
        'field-line': '#E3DFF3',
      },
      // Student sign-in / sign-up / onboarding steps (login, get-started, verify-otp, exam-selection, setup).
      onboarding: {
        page: '#F7F7FB', // OTP (desktop), exam and setup steps
        signup: '#FAFBF8', // get-started page
        warm: '#FBF9F4', // OTP page on mobile
        box: '#F8F9FA', // empty OTP digit box
        error: '#EF4444', // phone field error border and message
        radio: '#D0D5DD', // unselected radio dot
        label: '#6B6B80', // sign-up field label
        ink: '#241D52', // class card titles
        gold: '#C08A0A', // setup section labels, stream count
        'notice-soft': '#FEF3E7', // info banner
        'notice-text': '#92400E',
        'notice-icon': '#B45309', // banner icon, "SOON" badge
        // Class setup (previous app's CbseSetupComponent): page, top bar, picked card, captions, stream icons.
        'class-page': '#F9F8FE',
        'class-bar': '#EEEDF5', // top bar bottom border
        'class-pick': '#ECE8FB', // selected class / stream card
        'class-muted': '#6B6B85', // step label, subtitle
        'class-radio': '#C9C9D6', // unselected stream radio
        'stream-pcm': '#3B9BE0',
        'stream-pcb': '#2FA36B',
        'stream-humanities': '#5B4FD6',
      },
      // My Account (profile), parent, help and support, delete account (previous app's profile pages).
      account: {
        ink: '#1E1B39', // titles, toast background
        hover: '#33257A', // primary button hover
        line: '#ECECF3', // card borders, row dividers
        outline: '#D8D4E8', // outline buttons, inputs
        soft: '#F7F7FA', // info boxes, completion box
        tile: '#F4F3FA', // contact switch track, topic chips
        track: '#E4E2F0', // progress track, disabled button
        bone: '#ECEAF3', // skeletons, upload track
        body: '#344054', // FAQ answers, chip text
        placeholder: '#98A2B3',
        'disabled-text': '#9B97B8',
        avatar: '#F28C28', // initials circle
        progress: '#F4A340', // mobile card progress bar
        'progress-text': '#F4C27A',
        'gold-soft': '#FFF1DC', // plan chip, "In progress" badge
        gold: '#B86A00',
        'info-soft': '#EDE9FE', // sheet icon circle
        'ok-soft': '#E8F6EE',
        'ok-line': '#ABEFC6', // "is linked" banner
        'ok-text': '#067647',
        'error-line': '#F04438', // invalid input border
        'error-text': '#B42318',
        'error-soft-line': '#FDA29B', // wrong OTP digit
        'danger-line': '#FECDCA', // "Remove photo" outline
        logout: '#D03B3B',
        'logout-soft': '#FEF2F2',
        'offline-line': '#FEDF89',
        'offline-text': '#7A2E0E',
        'closed-soft': '#F2F4F7', // "Closed" request badge
        closed: '#475467',
        'toast-action': '#C7BFFB',
        handle: '#D0D5DD', // sheet grab handle
        scrim: '#1A1733', // desktop modal overlay (40%)
        'card-hover': '#FBFAFF', // store link hover
      },
      // Crash course "Final Over" pages (Figma v3.2): plan, day, chapter and task screens of the crash-course category.
      crash: {
        page: '#F5F5FA', // light grey-lilac page background
        ink: '#1B1B2F', // headings, titles
        body: '#3E3E52', // body text
        muted: '#6B6B80', // secondary text
        faint: '#9A9AAE', // captions, padlocks, coming-up text
        line: '#E6E5EE', // card borders, dividers
        track: '#ECEBF3', // progress tracks, toggle background
        chip: '#EFEFF4', // grey chips ("Coming up", "Day 22", "Opens in 2 days")
        future: '#D9D8E3', // coming-up dots / marks
        done: '#0B7A55', // green ticks, done text, done chips
        'done-soft': '#E6F4EE', // done chips, quick-check right answer
        'done-line': '#BFE3D2',
        catch: '#A35F07', // amber text, part-done ring, catch-up dots
        'catch-soft': '#F7E8D3', // part-done day tile, catch-up chips
        'catch-card': '#FDF6EA', // catch-up card background
        'catch-line': '#F1DFC2', // catch-up card border
        buy: '#FFAA3E', // orange "Buy Topper" button, video progress
        'buy-hover': '#F59A28',
        tip: '#FFF6E8', // notes "Board tip" box
        night: '#1D1B33', // dark video stage, "Up next" banner
        'night-muted': '#B9B6D3', // text on the dark banner
        wrong: '#C2410C', // wrong answer text
        'wrong-soft': '#FDEEE6', // wrong answer background
        'wrong-line': '#F5C6AE',
      },
      // Manage Plans (/manage-plans) colours not in `account` (the previous app's plan cards).
      manage: {
        'card-line': '#E9E7F2', // plan card and invoice table borders
        'chip-line': '#C9BEFB', // "Extend plan" button border
        'chip-hover': '#E2DCFC', // "Extend plan" hover
        icon: '#F6F5FA', // invoices toggle circle
        active: '#128554', // "Active" status text
        'active-line': '#9DD8BB',
      },
    },
    fonts: {
      sans: "var(--font-poppins), 'Poppins', ui-sans-serif, system-ui, sans-serif",
      // Rounded display face used for headings in the original design.
      display: "var(--font-baloo), 'Baloo 2', var(--font-poppins), ui-sans-serif, sans-serif",
      // Decorative maths symbols and formulas on the "Ask Socrates" card.
      serif: "ui-serif, Georgia, 'Times New Roman', serif",
      mono: 'ui-monospace, SFMono-Regular, Menlo, monospace',
      // Partners portal sign-in / sign-up body text (loaded by app/partners/layout.tsx).
      partner: "var(--font-source-sans), 'Source Sans 3', ui-sans-serif, system-ui, sans-serif",
      // Board test player (previous app's font-gilroy; loaded by app/(student)/[exam]/(focus)/layout.tsx, which re-declares it).
      gilroy: "var(--font-gilroy-face), 'Gilroy', var(--font-poppins), ui-sans-serif, sans-serif",
      // Parents portal sign-in: the previous app rendered it in the browser's default sans face.
      plain: 'Arial, Helvetica, sans-serif',
      // Dashboard journey card (previous app's font-dmSans / font-patrickHand; loaded by the dashboard layout, which re-declares them).
      notebook: "var(--font-dm-sans-face), 'DM Sans', ui-sans-serif, system-ui, sans-serif",
      hand: "var(--font-patrick-hand-face), 'Patrick Hand', cursive",
      // Prepzy Advantage My Books: handwritten "your … notebook" (loaded by app/(student)/[exam]/(app)/my-books/layout.tsx).
      caveat: "var(--font-caveat-face), 'Caveat', cursive",
      // Crash course pages (Figma v3.2): serif headings (Noto Serif) and the sans body (Noto Sans), loaded by the root layout.
      'crash-serif': "var(--font-noto-serif), 'Noto Serif', Georgia, serif",
      'crash-sans': "var(--font-noto-sans), 'Noto Sans', var(--font-poppins), ui-sans-serif, system-ui, sans-serif",
    },
    // [font-size, line-height]
    fontSizes: {
      xs: ['12px', '16px'],
      sm: ['14px', '22px'],
      md: ['16px', '24px'],
      lg: ['18px', '26px'],
      xl: ['20px', '28px'],
      '2xl': ['24px', '32px'],
      '3xl': ['32px', '40px'],
      '4xl': ['48px', '56px'],
      display: ['64px', '72px'],
    },
    fontWeights: {
      regular: 400,
      medium: 500,
      semibold: 600,
      bold: 700,
    },
    radius: {
      sm: '8px',
      md: '12px',
      lg: '16px',
      xl: '20px',
      '2xl': '24px',
      full: '9999px',
    },
    // Tailwind's numeric scale in pages: p-1 = 4px, p-4 = 16px, gap-6 = 24px. Change this to rescale the app.
    spacingUnit: '4px',
    // Named spacing used by component styles below (paddingX: 'md').
    spacing: {
      '2xs': '4px',
      xs: '8px',
      sm: '12px',
      md: '16px',
      lg: '24px',
      xl: '32px',
      '2xl': '48px',
    },
    shadows: {
      sm: '0 1px 2px rgb(16 24 40 / 0.06)',
      card: '0 4px 16px rgb(16 24 40 / 0.08)',
      lg: '0 12px 32px rgb(16 24 40 / 0.12)',
      'brand-glow': '0 8px 24px rgb(61 52 139 / 0.35)',
      'focus-ring': '0 0 0 4px rgb(61 52 139 / 0.12)',
      // App shell (ported from the previous app)
      header: '0 0 24px 0 rgb(226 226 226)',
      'bar-up': '0 -2px 10px rgb(0 0 0 / 0.1)',
      raised: '0 6px 14px rgb(61 52 139 / 0.35)',
      'cta-dark': '0 6px 24px 0 rgb(0 0 0 / 0.33)',
      // Lecture video player
      'player-button': '0 10px 25px rgb(0 0 0 / 0.35)', // big centre play button
      'player-spinner': '0 0 20px rgb(0 0 0 / 0.35)',
      'player-thumb': '0 0 0 3px rgb(67 56 202 / 0.35)', // seek thumb ring
      'player-frame': '0 25px 60px -20px rgb(0 0 0 / 0.7)', // competitive (NEET) frame
      'socrates-card': '0 8px 25px rgb(61 51 140 / 0.10)', // doubt solver cards
      'socrates-book': '0 8px 18px rgb(31 26 77 / 0.25)', // centred textbook
      'socrates-pick': '0 11px 42px rgb(240 178 64 / 0.55), 0 14px 22px rgb(89 56 10 / 0.26)', // selected textbook
      'socrates-sheet': '0 8px 30px rgb(31 26 77 / 0.25)', // Ask sheet, Atlas panel
      'socrates-bubble': '0 2px 8px rgb(31 26 77 / 0.06)', // tutor bubble
      'schools-card': '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)', // schools portal cards
      'voice-avatar': '0 10px 24px -12px rgb(61 52 139 / 0.5)', // live talk: tutor photo
      'voice-menu': '0 18px 40px -14px rgb(61 52 139 / 0.4)', // live talk: language menu
      'voice-pill': '0 6px 16px -8px rgb(61 52 139 / 0.7)', // live talk: open language pill
      'voice-bar': '0 16px 32px -16px rgb(35 33 58 / 0.6)', // live talk: mini bar
      'voice-cta': '0 6px 14px -8px rgb(79 70 229 / 0.9)', // Vedica "Talk live"
      'voice-live': '0 4px 12px rgb(61 52 139 / 0.25)', // Atlas "Live chat" pill
      'schools-pop': '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)', // profile dropdown
      'journey-card': '0 20px 25px -5px rgb(0 0 0 / 0.1), 0 8px 10px -6px rgb(0 0 0 / 0.1)', // dashboard journey card (previous app's shadow-xl)
      'journey-cta': '0 8px 18px rgb(255 170 62 / 0.25)', // journey card amber pill
      'journey-slim': '0 20px 33px -5px rgb(30 30 30 / 0.1), 0 8px 10px -6px rgb(30 30 30 / 0.1)', // phone slim journey card
      'welcome-cta': '0 4px 12px 0 rgb(0 0 0 / 0.18)', // welcome card (half) upgrade button
      // Student sign-in / onboarding (ported from the previous app)
      'onboarding-form': '0 16px 48px rgb(0 0 0 / 0.175)', // floating form card
      // NEET "Today's DPP" card (previous app's Tailwind shadow-sm on the card, shadow-md on the pencil circle).
      'dpp-card': '0 1px 3px 0 rgb(0 0 0 / 0.1), 0 1px 2px -1px rgb(0 0 0 / 0.1)',
      'dpp-icon': '0 4px 6px -1px rgb(0 0 0 / 0.1), 0 2px 4px -2px rgb(0 0 0 / 0.1)',
      'onboarding-field': '0 4px 24px rgb(61 52 139 / 0.18)', // phone field
      'onboarding-field-error': '0 4px 24px rgb(239 68 68 / 0.18)',
      'onboarding-cta': '0 6px 20px rgb(61 52 139 / 0.35)', // mobile submit
      'onboarding-continue': '0 6px 20px rgb(61 52 139 / 0.3)', // exam / setup continue
      'onboarding-continue-hover': '0 10px 28px rgb(61 52 139 / 0.35)',
      'onboarding-class-card': '0 6px 18px rgb(61 52 139 / 0.08)', // class card hover
      'onboarding-class-continue': '0 8px 24px rgb(61 52 139 / 0.25)', // class setup continue
      'onboarding-class-continue-hover': '0 12px 32px rgb(61 52 139 / 0.35)',
      'onboarding-verify': '0 6px 20px rgb(18 4 120 / 0.28)', // OTP verify
      'onboarding-card': '0 10px 40px rgb(26 18 64 / 0.05)', // OTP card (desktop)
      'onboarding-card-float': '0 12px 32px rgb(26 18 64 / 0.14)', // OTP card over the hero (mobile)
      'onboarding-tile': '0 2px 10px rgb(26 18 64 / 0.05)', // feature rows (mobile)
      'onboarding-stat': '0 2px 10px rgb(26 18 64 / 0.04)', // stat rows (mobile)
      'onboarding-bar': '0 -10px 28px rgb(0 0 0 / 0.07)', // pinned bottom bar
      'onboarding-bar-soft': '0 -8px 24px rgb(0 0 0 / 0.06)',
      // My Account (profile) pages
      'account-modal': '0 16px 44px rgb(26 23 51 / 0.18)', // dialogs, sheets on desktop
      'account-toast': '0 16px 44px rgb(31 26 56 / 0.18)',
      'account-tab': '0 1px 4px rgb(26 23 51 / 0.08)', // selected contact method
      // Crash course pages
      'crash-card': '0 1px 2px rgb(27 27 47 / 0.04)', // cards (thin border + hairline shadow)
      'crash-pop': '0 18px 48px rgb(27 27 47 / 0.18)', // full plan modal, hover cards, sheets
    },
    breakpoints: {
      sm: '640px',
      md: '768px',
      lg: '1024px',
      xl: '1280px',
      '2xl': '1440px',
    },
  },

  // Semantic colours used by components and pages. Themes override these.
  semantic: {
    brand: 'brand.700',
    'brand-hover': 'brand.600',
    'brand-soft': 'brand.50',
    'brand-subtle': 'brand.100',
    'brand-deep': 'brand.800',
    'brand-light': 'brand.500',
    'on-brand': 'neutral.0',
    ink: 'brand.950',
    'foreground-soft': 'neutral.650',
    'foreground-subtle': 'neutral.400',
    line: 'neutral.150',
    gold: 'accent.600',
    canvas: 'neutral.50',
    surface: 'neutral.0',
    foreground: 'neutral.900',
    'foreground-muted': 'neutral.500',
    border: 'neutral.200',
    'border-strong': 'brand.200',
    focus: 'brand.600',
    accent: 'accent.500',
    'accent-soft': 'accent.50',
    info: 'info.600',
    'info-soft': 'info.50',
    success: 'success.600',
    'success-soft': 'success.50',
    warning: 'warning.600',
    'warning-soft': 'warning.50',
    danger: 'danger.600',
    'danger-soft': 'danger.50',
    // Status icons (offline / error / toast) on My Account and Manage Plans.
    'warning-strong': 'warning.700', // offline
    'danger-strong': 'account.error-text', // error, alert
    'danger-light': 'danger.400', // error toast (on the dark toast)
    'success-light': 'success.300', // success toast (on the dark toast)
    'loader-light': 'account.toast-action', // loading toast (on the dark toast)
  },

  // Per exam-category themes (chosen from the exam registry). Empty = same as the default.
  themes: {
    board: {},
    competitive: {},
    prepzy_advantage: {},
    // Crash course category: same brand, the designs' grey-lilac page.
    crash: { canvas: 'crash.page' },
  },

  components: {
    button: {
      base: {
        fontFamily: 'sans',
        fontSize: 'sm',
        fontWeight: 'semibold',
        radius: 'md',
        gap: 'xs',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'transparent',
        focus: { outline: '2px solid var(--color-focus)', outlineOffset: '2px' },
        disabled: { opacity: 0.5, cursor: 'not-allowed' },
      },
      variants: {
        intent: {
          primary: { background: 'brand', color: 'on-brand', hover: { background: 'brand-hover' } },
          secondary: { background: 'brand-soft', color: 'brand', hover: { background: 'brand-subtle' } },
          outline: {
            background: 'surface',
            color: 'brand',
            borderColor: 'border-strong',
            hover: { background: 'brand-soft' },
          },
          ghost: { background: 'transparent', color: 'brand', hover: { background: 'brand-soft' } },
          accent: { background: 'accent', color: 'on-brand', hover: { background: 'accent.400' } },
          danger: { background: 'danger', color: 'on-brand', hover: { opacity: 0.9 } },
        },
        size: {
          sm: { height: '32px', paddingX: 'sm', fontSize: 'xs' },
          md: { height: '40px', paddingX: 'md' },
          lg: { height: '48px', paddingX: 'lg', fontSize: 'md' },
          // Main call-to-action on auth screens.
          xl: {
            height: '60px',
            paddingX: 'lg',
            fontSize: 'md',
            fontWeight: 'bold',
            radius: '14px',
            shadow: 'brand-glow',
          },
        },
        width: {
          auto: {},
          full: { width: '100%' },
        },
      },
      defaults: { intent: 'primary', size: 'md', width: 'auto' },
    },

    card: {
      base: {
        background: 'surface',
        color: 'foreground',
        radius: 'xl',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'border',
        gap: 'sm',
      },
      variants: {
        appearance: {
          elevated: { borderColor: 'transparent', shadow: 'card' },
          outline: {},
          tinted: { background: 'brand-soft', borderColor: 'border-strong' },
          highlight: { background: 'accent-soft', borderColor: 'accent.400', borderWidth: '2px' },
        },
        padding: {
          none: { padding: '0' },
          sm: { padding: 'sm' },
          md: { padding: 'md' },
          lg: { padding: 'lg' },
        },
      },
      defaults: { appearance: 'elevated', padding: 'md' },
      slots: {
        header: { base: { gap: '2xs' } },
        title: { base: { fontSize: 'lg', fontWeight: 'semibold', color: 'foreground' } },
        description: { base: { fontSize: 'sm', color: 'foreground-muted' } },
        content: { base: { fontSize: 'sm' } },
        footer: { base: { gap: 'xs' } },
      },
    },

    input: {
      base: {
        fontFamily: 'sans',
        fontSize: 'sm',
        color: 'foreground',
        background: 'surface',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'border',
        radius: 'md',
        paddingX: 'sm',
        placeholder: { color: 'foreground-muted' },
        hover: { borderColor: 'border-strong' },
        focus: { borderColor: 'brand', outline: '3px solid var(--color-brand-soft)' },
        invalid: { borderColor: 'danger' },
        disabled: { background: 'canvas', opacity: 0.7, cursor: 'not-allowed' },
      },
      variants: {
        size: {
          sm: { height: '32px' },
          md: { height: '40px' },
          lg: { height: '48px', fontSize: 'md', paddingX: 'md' },
        },
      },
      defaults: { size: 'md' },
    },

    // A control with a prefix (country code, icon …) and an input that share one border.
    'input-group': {
      base: {
        background: 'surface',
        color: 'ink',
        borderWidth: '2px',
        borderStyle: 'solid',
        borderColor: 'brand',
        radius: 'lg',
        height: '64px',
        focusWithin: { shadow: 'focus-ring' },
        invalid: { borderColor: 'danger' },
      },
      slots: {
        prefix: {
          base: {
            paddingX: 'md',
            gap: '2xs',
            borderColor: 'line',
            css: { 'border-right-width': '1.5px', 'border-right-style': 'solid' },
          },
        },
        input: { base: { fontSize: 'lg', fontWeight: 'bold', color: 'ink', paddingX: 'sm' } },
      },
    },

    textarea: {
      base: {
        fontFamily: 'sans',
        fontSize: 'sm',
        color: 'foreground',
        background: 'surface',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'border',
        radius: 'md',
        padding: 'sm',
        minHeight: '160px',
        placeholder: { color: 'foreground-muted' },
        hover: { borderColor: 'border-strong' },
        focus: { borderColor: 'brand', outline: '3px solid var(--color-brand-soft)' },
        invalid: { borderColor: 'danger' },
        disabled: { background: 'canvas', opacity: 0.7, cursor: 'not-allowed' },
      },
    },

    field: {
      base: { gap: '2xs' },
      slots: {
        label: { base: { fontSize: 'sm', fontWeight: 'medium', color: 'foreground' } },
        hint: { base: { fontSize: 'xs', color: 'foreground-muted' } },
        error: { base: { fontSize: 'xs', color: 'danger' } },
      },
    },

    badge: {
      base: { fontSize: 'xs', fontWeight: 'semibold', radius: 'full', paddingX: 'xs', height: '22px', gap: '2xs' },
      variants: {
        tone: {
          brand: { background: 'brand-soft', color: 'brand' },
          neutral: { background: 'canvas', color: 'foreground-muted' },
          accent: { background: 'accent-soft', color: 'accent' },
          info: { background: 'info-soft', color: 'info' },
          success: { background: 'success-soft', color: 'success' },
          warning: { background: 'warning-soft', color: 'warning' },
          danger: { background: 'danger-soft', color: 'danger' },
        },
      },
      defaults: { tone: 'brand' },
    },

    alert: {
      base: {
        radius: 'lg',
        padding: 'md',
        gap: 'xs',
        fontSize: 'sm',
        color: 'foreground',
        borderWidth: '1px',
        borderStyle: 'solid',
      },
      variants: {
        tone: {
          info: { background: 'info-soft', borderColor: 'info' },
          success: { background: 'success-soft', borderColor: 'success' },
          warning: { background: 'warning-soft', borderColor: 'warning' },
          danger: { background: 'danger-soft', borderColor: 'danger' },
          brand: { background: 'brand-soft', borderColor: 'border-strong' },
        },
      },
      defaults: { tone: 'info' },
      slots: {
        title: { base: { fontWeight: 'semibold' } },
      },
    },

    spinner: {
      base: { color: 'brand' },
      variants: {
        size: {
          sm: { width: '16px', height: '16px' },
          md: { width: '24px', height: '24px' },
          lg: { width: '40px', height: '40px' },
        },
      },
      defaults: { size: 'md' },
    },

    skeleton: {
      base: { background: 'brand-subtle', radius: 'sm' },
    },

    // The fill uses the root's text colour, so `tone` only needs to set `color`.
    progress: {
      base: { background: 'brand-subtle', radius: 'full', height: '8px', color: 'brand' },
      variants: {
        tone: {
          brand: {},
          success: { color: 'success' },
          accent: { color: 'accent' },
          danger: { color: 'danger' },
        },
      },
      defaults: { tone: 'brand' },
      slots: {
        indicator: { base: { background: 'currentColor', radius: 'full' } },
      },
    },

    dialog: {
      base: {},
      slots: {
        overlay: { base: { background: 'rgb(16 24 40 / 0.5)' } },
        content: {
          base: {
            background: 'surface',
            color: 'foreground',
            radius: 'xl',
            shadow: 'lg',
            padding: 'lg',
            gap: 'md',
            width: 'calc(100% - 32px)',
            maxWidth: '480px',
          },
        },
        title: { base: { fontSize: 'xl', fontWeight: 'semibold' } },
        description: { base: { fontSize: 'sm', color: 'foreground-muted' } },
        footer: { base: { gap: 'xs' } },
      },
    },

    tabs: {
      base: { gap: 'md' },
      slots: {
        list: { base: { background: 'brand-soft', radius: 'lg', padding: '2xs', gap: '2xs' } },
        trigger: {
          base: {
            fontSize: 'sm',
            fontWeight: 'medium',
            color: 'foreground-muted',
            radius: 'md',
            paddingX: 'md',
            height: '36px',
            hover: { color: 'foreground' },
            selected: { background: 'surface', color: 'brand', shadow: 'sm' },
            focus: { outline: '2px solid var(--color-focus)', outlineOffset: '2px' },
          },
        },
      },
    },

    'option-group': {
      base: { gap: 'sm' },
    },

    // MCQ answer option in the exam player and result review.
    option: {
      base: {
        background: 'surface',
        color: 'foreground',
        fontSize: 'sm',
        radius: 'lg',
        padding: 'sm',
        gap: 'sm',
        borderWidth: '1px',
        borderStyle: 'solid',
        borderColor: 'border',
        cursor: 'pointer',
        hover: { borderColor: 'border-strong', background: 'brand-soft' },
        selected: { borderColor: 'brand', background: 'brand-soft' },
        focus: { outline: '2px solid var(--color-focus)', outlineOffset: '2px' },
        disabled: { cursor: 'default' },
      },
      variants: {
        result: {
          none: {},
          correct: { borderColor: 'success', background: 'success-soft' },
          incorrect: { borderColor: 'danger', background: 'danger-soft' },
        },
      },
      defaults: { result: 'none' },
      slots: {
        marker: {
          base: {
            width: '28px',
            height: '28px',
            radius: 'full',
            fontSize: 'xs',
            fontWeight: 'semibold',
            background: 'canvas',
            color: 'foreground-muted',
          },
        },
        label: { base: {} },
      },
    },

    // Question number cell in the exam palette.
    // Previous app: 44px rounded squares, two-digit bold numbers.
    'palette-item': {
      base: {
        width: '44px',
        height: '44px',
        radius: 'sm',
        fontSize: 'sm',
        fontWeight: 'bold',
        borderWidth: '1px',
        borderStyle: 'solid',
        cursor: 'pointer',
        focus: { outline: '2px solid var(--color-focus)', outlineOffset: '2px' },
      },
      variants: {
        status: {
          'not-visited': { background: 'neutral.120', borderColor: 'neutral.250', color: 'neutral.500' },
          skipped: { background: 'accent.400', borderColor: 'transparent', color: 'on-brand' },
          answered: { background: 'success.450', borderColor: 'transparent', color: 'on-brand' },
          marked: { background: 'brand', borderColor: 'transparent', color: 'on-brand' },
          // Result review
          correct: { background: 'success.450', borderColor: 'transparent', color: 'on-brand' },
          incorrect: { background: 'danger.450', borderColor: 'transparent', color: 'on-brand' },
          unattempted: { background: 'brand', borderColor: 'transparent', color: 'on-brand' },
          partial: { background: 'accent.400', borderColor: 'transparent', color: 'on-brand' },
        },
        current: {
          no: {},
          yes: { outline: '2px solid var(--color-brand)', outlineOffset: '2px' },
        },
      },
      defaults: { status: 'not-visited', current: 'no' },
    },
  },
});

export default designConfig;
