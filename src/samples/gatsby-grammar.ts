import { gatsbyTranslations } from './gatsby'

// 解析与样章逐句对应。测试检查每处「引文」都能在这一句中找到。
const notes = [
  `「my father gave me some advice」是主干。先读出父亲给了我一句忠告，开头那段补充当时我还年轻。
哪一句忠告｜「that」指回 advice，跟在后面的是“我一直反复琢磨的那一句”。把 advice 放回 turn over 后面，就知道我琢磨的是什么了。
时间有多长｜「I’ve been turning over」和「ever since」连起来，从父亲开口的那一刻一直延续到我讲故事的现在。`,
  `「he told me」是插话。把引号里的两段接起来，就能听见父亲说“每当……，就记住……”。
什么时候｜「Whenever you feel like criticizing anyone」说的是每次动了批评别人的念头。
记住什么｜把「all the people」和「haven’t had」连着看。父亲提醒他，世上并非人人都享有和他一样的条件。
>哪些条件｜「that you’ve had」修饰 advantages，指儿子自己享有的那些便利。`,
  '「we’ve always been unusually communicative」说的是父子俩一贯很能交流，in a reserved way 又点出两人说话都很含蓄。这恰好解释了后面的推断。a great deal 加强 more 的程度，父亲的言外之意远比说出口的多。',
  '「I’m inclined to reserve all judgements」说的是叙述者习惯暂缓判断。逗号后的 a habit 概括这一做法，接着用 has opened up 和 made 并列写出它的两种后果。not a few 说的是为数相当多。',
  `「The abnormal mind」是前半句的主语。后面的「and so」把这类人的特点和“我”在大学里遇到的误解连起来。
他们的特点｜「detect and attach itself to this quality」把发现和依附连在一起。这类人一察觉谁愿意听他们说心里话，就会缠上那个人。
我的遭遇｜「it came about that」引出后果。我被人冤枉成了政客。
>为何这么说｜「because I was privy to」交代别人这样猜的理由。我知道好多陌生人藏在心里的苦处。`,
  `「Most of the confidences were unsought」先说大多数人都是主动来吐露心事的。破折号后写我怎样躲，分号后解释我为什么躲。
怎样躲｜「I have feigned」带出三种伪装，装睡、装忙，或者故意轻佻得让人没法靠近。
>什么时候躲｜「when I realized」是我察觉的那一刻。察觉到什么？把后面的 that 接到「an intimate revelation」，就是对方快要说心里话了。
为什么躲｜「for」引出理由。把「the intimate revelations of young men」接到「are usually plagiaristic」，这些心里话听起来往往像抄来的，还明显有所隐瞒。
>留一点余地｜插在中间的「or at least the terms」收窄了批评的范围。至少他们表达时用的那些话是套来的。`,
  '「Reserving judgements」把“暂缓下判断”这个动作整体当作主语，所以后面用单数 is。a matter of infinite hope 点出这种做法所依靠的是对人始终抱有希望。',
  `「I am still a little afraid」先说我仍有些害怕。怕什么？「of missing something」说我怕漏看了什么，「if I forget that」引出这种担心的条件。
先跳过插话｜把 that 直接接到「a sense of the fundamental decencies」和「is parcelled out unequally at birth」。我怕忘记的是，人生来分得的基本道德感有多有少。
再放回插话｜「as my father snobbishly suggested」是父亲当年暗示的，「and I snobbishly repeat」是我如今照说的。连用两次 snobbishly，我也把自己揶揄了一回。`,
  '「after boasting this way of my tolerance」交代先前的自夸，boasting 的人就是主句的 I。随后 that it has a limit 说出他终于承认的事实，it 指前面夸过的宽容。',
  '「may be founded on」把品行比作建在某种地基上的东西，on 后用 or 并列两种截然不同的地基。句末 what it’s founded on 整体作 care 的宾语，what 对应前面提到的地基。',
  `「I wanted the world to be in uniform」说我希望世界像穿上制服一样整齐。分号后又用「I wanted」说我想摆脱什么。
看清比喻｜把「in uniform」和「at a sort of moral attention」并在一起。像穿着制服听令立正的队伍，人人都该守规矩。
读出厌倦｜「no more」接上「riotous excursions」。那些让人得以窥见人心的狂乱经历，我已经受够了。`,
  '「Only Gatsby」要和中间一长段补充说明之后的 was exempt from 连起来读，只有盖茨比例外。破折号后又喊出一次 Gatsby，接着用 who 解释这个例外何以令人意外。for which 里的 for 来自 have scorn for，which 指 everything。',
  `「If personality is」提出一个假设。把它接到「then there was something gorgeous about him」，就能看出我是在这个假设下夸盖茨比。
夸的是哪一点｜「some heightened sensitivity」把前面的“了不起”说具体了。他对生活可能给出的种种许诺格外敏感。
敏锐到什么程度｜「as if he were」开始打比方。后面的「that register earthquakes」修饰那些精密仪器，它们连万里之外的地震也能测到。`,
  `「This responsiveness」是全句的话题。破折号前说它和哪种性格毫无关系，后半句才说它到底是什么。
先排除误解｜「which is dignified」修饰 impressionability。把“容易受影响”冠以“创作气质”的美名，听得出一点讽刺。
再看他的天赋｜「an extraordinary gift for hope」就是异乎寻常地善于怀抱希望。「a romantic readiness」接着给这种天赋换了一种说法。
>有多罕见｜「I have never found」说我从未在别人身上见过。「it is not likely I shall ever find again」把时间再推向未来，恐怕以后也很难遇上。`,
  `「Gatsby turned out all right」先说盖茨比本人到头来还好。分号后才揭开让我一度对旁人的悲喜失去兴趣的原因。
找到强调的部分｜从「it is」一路读到「that temporarily closed out」。夹在中间的那段，就是究竟什么使我失去了兴趣。
>两种说法｜「what preyed on Gatsby」说的是折磨盖茨比的东西。「what foul dust」再把它比作追随他梦想扬起的污浊尘埃。`,
  '「My family have been」把一家人看作多个成员，所以动词用 have，后面也用 people。现在完成时配上 for three generations，表示家族的地位和富裕已经延续了三代。',
  `「we have a tradition that」引出家族传说。读到「but the actual founder」后转回事实，真正开创这一支的是祖父的兄弟。
顺着人物读｜「who came here」的 who 指这位叔祖父。后面来此定居、派人代自己参战、开办五金批发生意，都是他做的。
换了主语｜「that my father carries on today」修饰前面的生意。办生意的是叔祖父，今天把它做下去的是父亲。`,
  '「I’m supposed to look like him」里的 be supposed to 表示旁人的说法，尤其适合叙述者本人从未见过叔祖父的情形。破折号后补出人们拿来比照的依据，that hangs in father’s office 修饰那幅画像。',
  '「just a quarter of a century after my father」省去了父亲做的同一个动作，即毕业。后半句的 known as the Great War 是过去分词短语，修饰 migration，读到这里才知道叙述者所谓的“大迁徙”指的是哪场战争。',
  '「so thoroughly that」把程度和结果连在一起，他在反攻中尽兴到回家后反而坐立难安。restless 形容的是 I 回来时的状态。',
  '「Instead of being」引出的开头和主句共用主语 the Middle West。前面的 warm centre 和后面的 ragged edge 构成鲜明对照。破折号后的 so 引出决定，go 和 learn 同受 decided to 支配。',
  '「Everybody I knew」相当于 everybody that I knew，省去的 that 作 knew 的宾语。Everybody 语法上按单数处理，故用 was。后面的 it 指债券这一行，one more 说的是再添他这样一个单身汉。',
  '「talked it over」和后面的 said 共用主语 All my aunts and uncles。as if they were choosing 插入一个比方，写出亲戚们替他张罗工作时那副像在替孩子挑学校的神情。句末 with 引出他们开口时的表情。',
  '「Father agreed to finance me」里的 to finance 表示父亲答应要做的事，for a year 限定资助的时长。后半句把 I thought 插在 permanently 之后，点明打算长住只是他当时的想法。',
  `「The practical thing was to find rooms」先交代原来的打算。but 后说我为什么犹豫，so 后说我听见合租建议时的反应。
为什么犹豫｜「a warm season」说正是暖和的时候，「I had just left」说我刚离开一片草坪和绿树。两件事都让我舍不得乡间。
为什么动心｜把「when a young man」引出的那一段先放到一边，直接读「it sounded like a great idea」。it 就是中间这位同事提出的主意。
>什么主意｜「suggested that we take a house together」是建议我们合租。这里的 take 用原形来表达提议。`,
  '「a weather-beaten cardboard bungalow」是 the house 的同位语，补出房屋的模样，at eighty a month 则交代月租。读到 the firm ordered him to Washington 时，him 仍指找到房子的同事，最后换成 I 独自搬家。',
  `「I had a dog」读到这里，先跳过两道破折号之间的插话。我有的东西一件件排开，一只狗、一辆旧车，家里还雇了一位芬兰女人。
回看插话｜「at least I had him for a few days」是临时更正。him 指那只没几天就跑掉的狗。
再看句尾｜「who made my bed」的 who 指芬兰女人。铺床、做早饭、在炉前嘟囔，都是她的日常。`,
  '「until one morning」引出这段孤独日子结束的时刻。some man 和 stopped me 之间的 more recently arrived than I 补充说明那个男人来得比叙述者还晚。',
  '「How do you get to」是问路的常用说法。you 泛指任何想去那里的人。问号后「he asked helplessly」仍属同一句，交代谁在问，也写出他茫然无措的口气。',
  '「I told him」只明说了听话的人 him。至于告诉了他什么，读者可以从上一句问路的话里补出 how to get to West Egg village。',
  '「as I walked on」交代心情改变的时间，on 让 walked 有了继续前行的意思。句末的 no longer 也可以放回 was 和 lonely 之间，表示刚才的孤独已经消散。',
  '「a guide, a pathfinder, an original settler」是跟在 I was 后面的三个并列表语。三个身份越说越大，把一次小小的指路写出了开拓者的自豪感。',
  '「had casually conferred on me」用过去完成时回望刚才那次问路。confer 的宾语是放在后面的 the freedom of the neighbourhood，on me 点明这份“权利”给了谁。',
  `「I had that familiar conviction」是主干。前面写眼前的景象，后面说我又相信了什么。
景象｜「with the sunshine」一路带出阳光和飞快长出的树叶。「just as」把这股长势比作电影里的快镜头。
信念｜「that life was beginning over again」解释 conviction 的内容。眼前万物都在生长，我也觉得生活正随着夏天重新开始。`,
  '「There was so much to read」先写有许多书可读，and 后又接上 so much fine health。前一个不定式 to read 让人想到自己去读书，后一个 to be pulled down 则用被动形式把健康写成可以从空气中汲取的东西。for one thing 表示先举出其中一点。',
  `「I bought a dozen volumes」和「they stood on my shelf」是两个相连的画面。我买了十二册书，它们红金相间地立在书架上。
新得发亮｜「like new money from the mint」把书比作刚从铸币厂出来的新钱，恰好呼应这些金融书的主题。
谁在许诺｜「promising to unfold」仍然说这些书，仿佛它们能揭开闪闪发光的秘密。末尾的「that only Midas and Morgan and Maecenas knew」说明以往只有谁才知道这些秘密。`,
  '「the high intention of reading」中的 of 后面用动名词 reading，交代这番雄心究竟是什么。句尾 besides 意为“除此之外”，把他打算再读的书和刚买的十二册联系起来。',
  `「I was rather literary in college」接到破折号后的「and now」。我大学时爱好文学，如今又打算重拾旧好。
中间的例子｜「one year I wrote」是插进来的一件往事。我曾经写过一批郑重其事、内容却平淡无奇的社论。
看出反讽｜「was going to」管着重新带回和再次成为两个动作。最后说眼界最窄的专家，偏偏是人们口中的“全才”。`,
  '「life is much more successfully looked at」把 look at 用成被动语态，介词 at 仍然保留，life 是被观察的对象。from a single window 说明观察的角度，much 加强 more successfully 的比较程度。',
]

export const gatsbyGrammar: ReadonlyMap<string, string> = new Map(
  gatsbyTranslations.flatMap(({ en }, index): [string, string][] => {
    const note = notes[index]
    return note ? [[en, note]] : []
  }),
)
