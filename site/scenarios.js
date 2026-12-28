// Fictional examples. Only the user's own selected words enter the interactive demo.
export const scenarios = [
  {
    id: "counseling",
    zh: {
      name: "AI 心理咨询",
      headline: "那次会上，我最想聊的是哪一句话？",
      lead: "会上说了句“我没意见”，走到电梯口，才跟同事说了心里的想法。在日记和咨询应用里分别同意共享后，我选了一句话，留给下次谈。",
      source: "随手日记",
      reader: "咨询对话",
      first: "下次聊开会的事，我想从那句“我没意见”说起。",
      updated: "开会的事，我改主意了。先聊聊我在电梯口说的那句“其实我有个想法”。",
      query: "开会的事，我想从哪句话聊起？",
      factKey: "meeting_topic",
      why: "把最近选的那句话还给我，再问一句“今天还想从这里开始吗？”我也可以聊别的。",
      limit: "选了哪句话，只说明当时想谈什么。凭这几句话，无法判断我为什么等到散会才说出想法。",
      more: [
        {
          title: "给一个问题留点时间",
          before: "你一连问三件事，我就只顾着想先答哪个了。一次问我一个就好。",
          after: "下次聊起和人争执的事，可以先问“当时你最想让对方听见的是什么？”接着等我回答。",
          guard: "我没马上回答，也可能还在想。别把停顿解释成抗拒。"
        },
        {
          title: "“卡住了”是什么意思",
          before: "我说“卡住了”，就是话到了嘴边没说出来。咱们先用这个词吧。",
          after: "再听见“又卡住了”，可以沿用我的说法，问我这次是哪句话到了嘴边。",
          guard: "同一个词，每次的意思都可能有变化。别用它给人下诊断。"
        }
      ]
    },
    en: {
      name: "AI counseling",
      headline: "Which part of that meeting did I want to talk about?",
      lead: "In the meeting I said, “That’s fine by me,” and only spoke my mind to a colleague by the elevator. After opting in to sharing in both apps, I picked one line in my journal to come back to in counseling.",
      source: "Journal",
      reader: "Counseling chat",
      first: "Next time we talk about the meeting, I’d like to start with “That’s fine by me.”",
      updated: "I’ve changed my mind about the meeting. Let’s start with what I said by the elevator, “Actually, I have an idea.”",
      query: "Which line from the meeting did I want to start with?",
      factKey: "meeting_topic",
      why: "The app can show me the last line I picked and ask, “Is this where you’d like to start today?” I can take the conversation somewhere else.",
      limit: "The choice of a starting point says little about why I held back in the meeting.",
      more: [
        {
          title: "Room for one question",
          before: "When you ask three questions at once, I get stuck choosing which to answer. One question at a time, please.",
          after: "When I bring up an argument, the app can ask, “What did you most want them to hear?” and give me time to answer.",
          guard: "A pause could mean I’m thinking. Leave room for me to say how I feel."
        },
        {
          title: "Keep my words for it",
          before: "When I say I froze, I mean I had the words on the tip of my tongue. I’d like to call it that for now.",
          after: "If I say “I froze again,” the app can use my words and ask what I was about to say this time.",
          guard: "My words may mean something different next time. Avoid drawing diagnostic conclusions from them."
        }
      ]
    }
  },
  {
    id: "companion",
    zh: {
      name: "AI 陪伴",
      headline: "还记得我的小木船做到哪一步了吗？",
      lead: "周末在餐桌上铺张旧报纸，一次只做一点，收桌时顺手记下进度。我给手作笔记和闲聊应用都开了共享，几周后坐火车时，又想聊聊那条船。",
      source: "手作笔记",
      reader: "旅途闲聊",
      first: "我的小木船刚刷好第一遍漆，接下来想剪块旧衬衫布做帆。",
      updated: "小木船的帆缝好了！我翻出几颗旧纽扣，想试试做舷窗。",
      query: "我的小木船做到哪一步了？",
      factKey: "boat_progress",
      why: "要是上回刚缝好帆，就可以从我还在琢磨的事聊起。“那几颗纽扣，后来放到船身上比过大小吗？”",
      limit: "想试试的事可能一直没做。隔了几周再聊，也不用追问我为什么没进展。",
      more: [
        {
          title: "小说读到哪一章",
          before: "我刚读完第四章，灯塔的门总算开了。后面的情节先别剧透啊。",
          after: "我再提起守塔人时，先问我读到哪儿了。也可以问问我，门开那一刻我以为会看见什么。",
          guard: "别根据过了几天猜我的阅读进度，也别拿后面的情节来暗示结局。"
        },
        {
          title: "一盆薄荷的名字",
          before: "窗台那盆薄荷，我给它起了个名叫“小森林”。",
          after: "听我说“小森林冒新芽了”，就能接着聊那盆薄荷，问问新芽是从哪儿冒出来的。",
          guard: "这个昵称只用来指那盆薄荷。换了话题，先听清我在说什么。"
        }
      ]
    },
    en: {
      name: "AI companionship",
      headline: "How far did I get with my little wooden boat?",
      lead: "On weekends I spread newspaper over the kitchen table, work on the boat a little and jot down where I stopped. I turned on sharing in both my craft log and my chat app, and weeks later I felt like talking about the boat on a train ride.",
      source: "Craft log",
      reader: "Travel chat",
      first: "My little wooden boat has its first coat of paint. Next I want to cut a sail from an old shirt.",
      updated: "I’ve sewn the sail for my wooden boat! I found some old buttons I might use for portholes.",
      query: "How far did I get with my wooden boat?",
      factKey: "boat_progress",
      why: "If the sail is finished, the app can pick up on an idea I was considering and ask, “Did you hold those buttons up against the hull to see if they fit?”",
      limit: "I might never get around to an idea. Give me room to pick up a hobby again at my own pace.",
      more: [
        {
          title: "A bookmark in a mystery",
          before: "I just finished chapter four. The lighthouse door finally opened! Let’s only talk about what I’ve read so far.",
          after: "When I bring up the lighthouse keeper, ask how far I’ve read. We could talk about what I expected to see when the door opened.",
          guard: "Time passing tells you little about my reading pace. Even a hint about the ending can spoil the story."
        },
        {
          title: "A name for the mint",
          before: "I’ve named the pot of mint on the windowsill Little Forest.",
          after: "When I say “Little Forest has new shoots,” the app can pick up on the mint and ask where the shoots are coming through.",
          guard: "That nickname belongs to one plant. Check the context before using it in a different conversation."
        }
      ]
    }
  },
  {
    id: "listening",
    zh: {
      name: "倾诉",
      headline: "我习惯分几条发，能等我讲完吗？",
      lead: "有时第二条还没打完，上一条的回复已经来了，后面的话一下就断了。我在两个应用里都同意共享，只选了接话的偏好，事情的经过留在当次对话里。",
      source: "树洞",
      reader: "夜话",
      first: "我分几条发的时候，每条回我一句“在听”就好。",
      updated: "以后我分几条发的时候，等我说“讲完了”再回我吧。",
      query: "我分几条发的时候，想让你怎么回？",
      factKey: "reply_timing",
      why: "如果聊天应用能等我发完几条消息，它就可以按我最近说的节奏接话。要是我中途说“现在想听听你怎么想”，就按这次的意思来。",
      limit: "应用只把我选的那句话写入共享空间。倾诉的内容和涉及的人，都要留在当次对话里。",
      more: [
        {
          title: "说完以后，先问一声",
          before: "我说完一件烦心事，你先问我想不想听建议。",
          after: "等我讲完，可以问“想一起想办法，还是再说一会儿？”我说还想讲，就继续听。",
          guard: "只保留我对建议的偏好。事情牵涉的人和来往消息都留在这次对话里。"
        },
        {
          title: "用一句晚安收尾",
          before: "我说“今天到这儿吧”，回我一句晚安就好。",
          after: "晚上听到这句话，就道声晚安，让对话停在这里。",
          guard: "这句话只约定了怎么收尾。第二天别主动翻出昨晚的话题，也别擅自安排回访。"
        }
      ]
    },
    en: {
      name: "Listening",
      headline: "Can you wait while I type the rest?",
      lead: "Sometimes a reply arrives halfway through my second message and I lose my train of thought. I opted in to sharing in both apps and picked just my reply preference, leaving the story itself in that conversation.",
      source: "Listening room",
      reader: "Evening chat",
      first: "When I send several messages in a row, a quick “I’m listening” after each one helps.",
      updated: "When I send several messages in a row, please wait until I say “I’m done” to reply.",
      query: "How do I like you to reply when I send several messages in a row?",
      factKey: "reply_timing",
      why: "If the chat app supports pauses between messages, it can follow my latest preference. If I say “I’d like to hear what you think now,” that takes priority.",
      limit: "The app writes only the line I picked into the shared space. The app should leave the rest of the conversation out of shared memory.",
      more: [
        {
          title: "Ask before offering advice",
          before: "After I’ve talked through something upsetting, ask if I’d like advice first.",
          after: "Once I finish, ask, “Would you like to think it through together or keep talking?” If I have more to say, give me the floor.",
          guard: "Keep only my preference about advice. Leave other people’s details and messages in the original conversation."
        },
        {
          title: "Ending with a good night",
          before: "When I say “That’s enough for today,” a simple good night is all I want.",
          after: "When I use those words in the evening, wish me good night and let the conversation end.",
          guard: "This only covers how to sign off. Bringing it up tomorrow or scheduling a check-in would need a separate invitation."
        }
      ]
    }
  },
  {
    id: "personal-agent",
    zh: {
      name: "个人 Agent",
      headline: "排练换了时间，周六还能约朋友吃午饭吗？",
      lead: "合唱团换了排练厅，周六的时间也跟着改了。我给排练笔记和日程助手都开了共享，朋友约饭时，就可以先查自己记下的新时间。",
      source: "排练笔记",
      reader: "日程助手",
      first: "每周六下午两点到四点是合唱排练，帮我把这段时间留出来。",
      updated: "周六的合唱排练改到上午十点到中午十二点了。",
      query: "我周六的合唱排练是几点到几点？",
      factKey: "choir_hours",
      why: "如果排练改到十二点才结束，助手可以先问我从排练厅到餐厅要多久，再结合我确认的路程和日历，找个能赶上的时间。",
      limit: "笔记里的时间可能又变了。改日历、订位或替我答复朋友之前，都需要我确认。",
      more: [
        {
          title: "给换车留出余地",
          before: "带大箱子换火车，我想在两班车之间至少留四十分钟。",
          after: "下次我说又要带大箱子，助手可以先列出换乘时间足够的几趟车，标明每趟要等多久。",
          guard: "轻装出门时再问一次我的偏好。列出车次也不等于可以替我买票。"
        },
        {
          title: "练习题和答案分开印",
          before: "给读书会印练习题时，答案单独放最后一页，我好先抽出来。",
          after: "下次整理题目，助手先排一份预览，把答案另起一页，方便我检查。",
          guard: "这条偏好只用于读书会的讲义。打印份数和发给谁，都等我另行确认。"
        }
      ]
    },
    en: {
      name: "Personal agent",
      headline: "Rehearsal moved. Can I still meet a friend for lunch on Saturday?",
      lead: "The choir moved to a new hall and our Saturday rehearsal changed with it. I enabled sharing in both my rehearsal notes and my planner, so when a friend suggested lunch I could check the hours I’d written down.",
      source: "Rehearsal notes",
      reader: "Planner",
      first: "Please keep two to four in the afternoon free for choir rehearsal every Saturday.",
      updated: "Saturday choir rehearsal now runs from ten in the morning to noon.",
      query: "What time does my Saturday choir rehearsal start and end?",
      factKey: "choir_hours",
      why: "If rehearsal now ends at noon, the planner can ask, “How long does it take you to get from the hall to the restaurant?” It can then use my answer and calendar to suggest a time.",
      limit: "My notes could be out of date. The planner needs my approval before changing my calendar, booking a table or replying to my friend.",
      more: [
        {
          title: "Time to change trains",
          before: "When I travel with my big suitcase, I want at least forty minutes between trains.",
          after: "If I mention the suitcase on my next trip, the agent can list connections with enough time and show the wait for each.",
          guard: "Ask again when I’m traveling light. Buying a ticket requires separate permission."
        },
        {
          title: "A detachable answer sheet",
          before: "For book club quizzes, put the answers on a separate last page so I can take it out.",
          after: "The next time I put a quiz together, the agent can start the answer key on a fresh page and show me a preview.",
          guard: "This preference applies to book club handouts. I still choose how many to print and who gets a copy."
        }
      ]
    }
  }
];
