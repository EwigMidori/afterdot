import { aliceTranslations } from './alice'

// 与 aliceTranslations 逐句对应。每条引用原文中的一处表达，测试会检查引用与句子的对应关系。
const notes = [
  `先找转折点｜冒号前写爱丽丝渐渐厌烦了，后面写她瞥见姐姐的书，才有了末尾那句自问。
烦什么｜「get very tired of」接「sitting」和「of having nothing to do」。她既坐腻了，又闲得无聊。
书里有什么｜「her sister was reading」修饰那本书。紧接着「but it had no pictures or conversations」点出她在意的两样东西，书里一样也没有。
连起来问｜跳过插入的「thought Alice」，把「what is the use of a book」和「without pictures or conversations」接起来。书里没图没对话，有什么用？`,
  `先看两个动作｜「she was considering」是爱丽丝正在盘算。「when suddenly」把她的思绪打断，一只白兔突然跑了过去。
她在盘算什么｜先跳过括号，把 considering 接到「whether」。她在权衡一件事值不值得做。
>怎样权衡｜「the pleasure of making a daisy-chain」是编花环的乐趣。「would be worth」后面是得费的工夫，要起身，还得去摘花。
再看括号｜「as well as she could」说她尽量在想。天热得她直犯困，偏偏这时白兔出现了。`,
  '「nor did Alice think」承接前面的 nothing，表示“爱丽丝也没觉得”，否定词 nor 放在句首使助动词 did 提到了主语前面。think it … out of the way 中，it 先占个位置，爱丽丝觉得寻常的事是后面提到的听见兔子自言自语。',
  '「Oh dear」整个儿是感叹语，表示“哎呀”或“糟了”。兔子连喊两声，听得出它已经慌了。',
  '兔子用第一人称 I 配 shall 说即将发生的事。「be late」里的 late 是形容词，跟在 be 后面表示“迟到”。',
  `先抓住爱丽丝｜「Alice started to her feet」是她突然站起来。「she ran across the field」接着写她追了出去，末尾才写她看见兔子钻进洞。
回到当时｜开头括号里「ought to have wondered」是事后觉得早该惊讶。真正让她站起来的，是「but when」后兔子掏表、看表、匆匆赶路这一串动作。
为什么站起来｜「for it flashed across her mind」说她脑子里闪过一个念头。后面的 that 引出她想到的事。
>什么念头｜她从没见过一只兔子有「either a waistcoat-pocket, or a watch」，不管是背心口袋还是能从里面掏出来的表。
接回行动｜「burning with curiosity」形容追出去时的爱丽丝。她好奇极了，正好赶上看见兔子钻进洞去。`,
  '方向词 down 放在句首，动词 went 随之提到主语 Alice 前面，「down went Alice」读起来就像眼看着她掉了下去。后半句的 considering 仍以爱丽丝为主语，never once 强调她连一次都没想过怎么出来。',
  `先看洞的走向｜「went straight on」和「dipped suddenly down」共用主语 The rabbit-hole。洞先笔直向前，忽地向下一斜。
再看爱丽丝｜「so suddenly that」说这变化快到了什么地步。「had not a moment」表示连一刻时间也没有。
接上后果｜「before she found herself falling」把两件事挨在一起。她连停下来的念头都还没来得及起，就发现自己已经在往下掉了。`,
  'Either … or … 列出两种猜测，井很深，或者她掉得很慢。后面的「for she had plenty of time」交代猜测的依据，那就是她还有大把工夫四下张望、琢磨接下来会怎样。',
  `按分号读｜爱丽丝的目光换了三个地方。先往下看，再看井壁，最后才看清木钉上挂着的东西。
向下看｜「make out」后接「what she was coming to」，合起来是想看清自己快落到哪里了。可「too dark to see anything」，黑得什么都看不见。
转向井壁｜「they were filled with」里的 they 指井壁。碗橱和书架先映入眼帘，接着才是地图和图画。「hung upon pegs」说这些图挂在木钉上。`,
  `先看罐子的去向｜「She took down a jar」写爱丽丝取下罐子，到「put it into one of the cupboards」又把它塞了回去。这一切都发生在下落途中。
先高兴后失望｜分号后两个 it 都指罐子。标签写着橙子酱，转到「but」才知道罐子是空的。
为什么费劲放回去｜「for fear of」接 killing，点明她怕砸死人。末尾「so managed to」省去了主语，还是爱丽丝设法把罐子塞进了碗橱。`,
  '先接上引语｜「thought Alice to herself」夹在爱丽丝的两段心里话中间。「Well」在这里是引出感想的语气词，前文同一个词指那口井。\n她在想什么｜「think nothing of」接「tumbling down stairs」，表示摔过这一跤，以后滚下楼梯也会觉得没什么大不了。',
  '把感叹句还原成陈述语序，就是 they’ll all think me brave。「How brave」把评价爱丽丝的形容词提前，突出她想象中家里人会有多佩服她。',
  '开头的 Why 表示说话时兴头上来了。「even if I fell」用过去式设想一个极端情形，和前面的 wouldn’t 呼应，说的是哪怕从屋顶摔下来，她也会一声不吭。',
  '「Which」回指爱丽丝刚说的整句话。叙述者把这句补充单独放进括号里，像是悄悄对读者打趣，说这话倒很可能是真的。',
  '「Down, down, down」只留下表示方向的副词，读者可以从上文补出“她往下掉”。同一个词重复三次，每次停顿都把下落的时间又拉长了一点。',
  '「come to an end」表示“结束”。故事用过去时叙述，would 从爱丽丝当时的角度往后看，配上 never，就有了“这到底要掉到什么时候”的焦急。',
  '她想知道什么｜「I wonder」引出问题。「how many miles」后仍是主语在前的「I’ve fallen」，问从掉进洞里到此刻共落了多远。\n谁在说话｜「she said aloud」接在问号后。前面还是心里话，这回她真的说出了声。',
  '「must be getting」用 must 表示有把握的推断，be getting 写的是逐渐靠近的过程。somewhere near 又给位置留了余地，她猜自己大概快到地心附近了。',
  `先接上引号｜「four thousand miles down」是爱丽丝估的距离。「yes, that’s about the right distance」是她肯定自己的估算。两句话之间夹着叙述者的插话。
插话说什么｜「though」和「still」遥相呼应。虽然眼下没法卖弄学问，自己把学过的东西念一遍也算练习。
>为什么没法卖弄｜「as there was no one to listen to her」嵌在让步的那一层，解释当时根本没人听。
又冒出个问题｜「but then I wonder」把话题从距离转到坐标。「what Latitude or Longitude」接到句尾的 to，问的正是自己到了什么经纬度。`,
  '「what Latitude was」是接在 had no idea 后的间接问句，按陈述语序把 was 放在 Latitude 后。or Longitude either 沿用前面的结构，意思是她对经度也一无所知。',
  '句首的「Presently」在这段叙事里表示“过了一会儿”。began again 省去了前文已有的说话动作，读者自然能接出她又开口了。',
  'I wonder 后面的 if 引出“会不会”这个疑问。「right through」里的 right 加强了 through 的语气，爱丽丝想的是自己会从地球这一头一路穿到另一头。',
  '「How funny」提到句首表示感叹，it 预指后面钻到人群里这件事。that 引出的从句修饰 people，其中 with their heads downward 描绘那些人头朝下走路的样子。',
  `先接上她的话｜「The Antipathies, I think」是她猜那群人的称呼，破折号后「but I shall have to ask them」是说还得亲口问一问。
为什么庆幸没人听｜她把表示“地球另一端的人”的 Antipodes 说成了 Antipathies。「as it didn’t sound」交代她自己也觉得用词奇怪。
究竟问什么｜「what the name of the country is」是要问的话，嵌在 ask 后面，is 仍留在句末。`,
  '「Please, Ma’am」是礼貌的开场和称呼。后面用 or 连接两个地名，构成选择问句，爱丽丝想请对方告诉她这里究竟是哪一处。',
  '两处 as 都让行屈膝礼和另一个动作同时发生，先是说话，接着是往下掉。「fancy curtseying」里的 fancy 是祈使语气，接动名词，邀请读者想象这个滑稽场面。',
  'Do you think 后接一个陈述语序的小句。「could manage it」里的 it 指上一句说的在半空中行屈膝礼，could 则请读者设想自己在那种处境中能否做到。',
  '「what an ignorant little girl」是被提前的感叹部分。把它放回 she’ll think me 后面，就能看出这是对 me 的评价，for asking 则说明爱丽丝担心自己因为什么遭到这样的评价。',
  '「it’ll never do」表示“这样做可不妥”，后面的 to ask 说清是哪件事。接着 see it written up 里的 it 指国名，written up 说明她希望能看到那个名字写在某处。',
  '「nothing else to do」里 else 放在 nothing 后面，to do 进一步限定“还有什么事可做”。so 引出结果，既然闲着，爱丽丝很快又说起话来。',
  '「Dinah’ll」是 Dinah will 的缩写，爱丽丝在猜黛娜今晚会怎样。句末的 I should think 是补上的一句“我想”，让这番猜测带上自言自语的口吻。',
  '「Dinah was the cat」用 was 把名字和身份连起来。叙述者插进来给读者补一句，前面提到的黛娜就是家里那只猫。',
  'I hope 后面省略了连接词 that，they’ll 指家里人会怎么做。「remember her saucer of milk」字面是“记得她那碟牛奶”，这里要从喝下午茶的情境里读出“记得给她倒牛奶”。',
  '「my dear」和 Dinah 都是在称呼同一只猫。爱丽丝从谈论黛娜转成直接呼唤她，所以下一句也跟着改用第二人称 you。',
  '「I wish you were」用过去式说此刻与现实有出入的愿望。黛娜还在家里，爱丽丝却巴不得她现在就能到这底下来陪自己。',
  'I’m afraid 和 you know 都是说话时插进来的短语。but 把话头从空中没有耗子转到也许能捉蝙蝠，「that’s very like a mouse」里的 that 指刚提到的蝙蝠。',
  '「do cats eat bats」用助动词 do 提问，主语 cats 和宾语 bats 都用复数泛指一类动物。把 I wonder 放到末尾，听起来就像爱丽丝问完才又自言自语补了一句。',
  '「went on saying」用 go on 接动名词，表示她继续念叨同一句话。插在引语前的 in a dreamy sort of way 描写她说话时那副迷迷糊糊的样子。',
  '「Do cats eat bats」沿用上一句的问法。重读 cats 和 bats 会听到相同的韵脚，两个词也正好给她接下来颠倒着念。',
  'and sometimes 后面省略了前文的说话动作。「Do bats eat cats」里 bats 占了主语的位置，cats 成了宾语，谁吃谁就这样反过来了。',
  'as 引出原因，couldn’t answer either question 表示两个问题她都答不上来。「which way she put it」是 matter 真正的主语，意思是她究竟把问题怎样说出口。',
  `先分清梦里梦外｜「She felt」和「had just begun to dream」说的是爱丽丝在打盹，刚开始做梦。
梦里发生了什么｜「she was walking」和「saying to her」共用 was。她一边牵着黛娜走，一边认真地问它。
问的是什么｜「did you ever eat a bat」是问黛娜以前有没有吃过蝙蝠。问话刚出口，下一句的响声就打断了梦。`,
  '「when suddenly」接上文的 had just begun to dream，合起来读就是“刚开始做梦，突然就……”。还没说清发生了什么，读者先听到一声 thump。',
  '「thump」在这里单独模拟重物着地的闷响。第二声紧跟第一声，句子要到下一行的 down she came 才交代是谁落了地。',
  '「down she came」把方向放在最前面，主语是代词 she，仍然排在动词 came 前面。对照先前的 down went Alice，可以看出名词主语和代词主语在这里的语序差别。',
  `先看动作｜「not a bit hurt」表示一点伤也没受。爱丽丝一跃而起，冒号后转到她看到了什么。
上下对照｜抬头只见一片漆黑，再往前看，「before her was another long passage」把地点放在句首，真正的主语是后面的通道。
还有谁｜「hurrying down it」写白兔沿着通道匆匆跑去。it 指刚刚看到的那条通道。`,
  `先看冒号｜前面「not a moment to be lost」催着赶紧行动。后面「away went Alice」把方向和动作放在名字前面，写她飞奔而去。
谁听到谁｜「was just in time to hear it say」的主语还是爱丽丝。她恰好听见白兔说话，say 是跟在 hear 和宾语 it 后面的动词原形。
插话放在哪｜「as it turned a corner」交代白兔开口的时机。白兔拐过墙角时，爱丽丝听见了它抱怨时间太晚。`,
  `先按冒号断开｜「She was close behind it」说爱丽丝紧跟着白兔，一拐弯兔子却消失了。冒号后镜头转向她所在的大厅。
谁在什么地方｜「she found herself」后面接地点，表示她发现自己身处一座又长又低的大厅。
两层修饰｜「which was lit up」说大厅由什么照亮。「hanging from the roof」再说明那一排灯挂在哪里。`,
]

export const aliceGrammar: ReadonlyMap<string, string> = new Map(
  aliceTranslations.map(({ en }, index) => [en, notes[index]]),
)
