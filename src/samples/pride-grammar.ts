import { prideTranslations } from './pride'

// 与样章逐句对应。首处引文保留原句片段，便于在调整分句时检查错位。
const notes: string[] = [
  `先看前半句｜「It is a truth」先说“这是个道理”。「universally acknowledged」放在道理后面，说人人都承认它。
这个道理是什么｜「It」给逗号后「that」引出的整句话占了个位置。把「a single man」接到「must be in want of a wife」，就是“单身汉肯定想娶妻”。
读出语气｜中间的「in possession of a good fortune」限定了是哪一种单身汉。偏偏是有钱人，又说得这么肯定，像是替邻居们说出了心里话。`,
  `先找主干｜从逗号后的「this truth is so well fixed」读起。上句那条“道理”已经深深扎根。扎在谁心里？四邻各家。
回看开头｜「However little known」一直管到「a neighbourhood」。无论大家对这位男子的心思知道多少，邻居们都认定那条道理。
>谁刚搬来｜「on his first entering」里，his 点明走进这个街区的是那位男子。整段说的是他初来乍到的时候。
再看结果｜「so well fixed」和「that he is considered」连起来读成“深信到这种地步，以至于……”。被大家这样看待的是那位男子。
合起来读｜连他的想法都还没弄清，各家就已认定他理当归自家某个女儿所有。`,
  '把插在称呼和问句之间的「said his lady to him one day」暂时拿开，就能看出太太在问“听说了吗”。have you heard 后的 that 引出消息内容，is let 是被动语态，庄园已经租出去了。',
  '「he had not」承接上句的 have you heard，省去了 heard about it。叙述用过去时 replied，先生在回答之前还没听说这件事，所以答话转述为过去完成时。',
  '「But it is」补全就是庄园确实已经租出去了。returned she 把说话人放到动词之后，for 则引出她的消息来源。has just been here 表示朗太太刚来过。',
  '「made no answer」把动词 make 和名词 answer 搭在一起，no 直接限定 answer。和上一回的 replied 对照，这次先生连一句话都没回。',
  '「Do not you」是今天常见的 Don’t you 的旧式语序，否定问句带着催促。who has taken it 整体作 know 的宾语，who 本身就是从句的主语，it 代指那座庄园。',
  '「have no objection to」里的 to 是介词，所以后面用 hearing。先生先把“想说”的人点明为 you，再说自己听听也无妨，巧妙避开了太太问的“你想知道吗”。',
  '「This」指先生刚才表示愿意听的那句话。enough 跟在 invitation 后面，意思是仅凭这样一句话，就足以让太太把消息全说出来了。',
  `先分三段｜把「Mrs. Long says」当作共同的开头。两个分号把朗太太的话分成三件事，每件事都用 that 接回“她说”。
谁租了房｜「that Netherfield is taken」先提庄园，接在 by 后面的才是租客，一位从英格兰北部来的有钱青年。
怎样谈妥｜「that he came down」开始讲看房。来的和对庄园很满意的都是这位青年。
>结果藏在里面｜「so much delighted with it that he agreed」连起来是“喜欢得当场就谈妥了”。这个 that 说的是看房的结果。
何时入住｜「that he is to take possession」又接回“她说”。「is to」和「are to」分别交代主人和仆人已经定好的安排。`,
  '「his name」是问句的主语，疑问词 What 放在句首，系动词 is 移到主语前面。his 指刚才提到的年轻租客。',
  '「Bingley」一个姓就答全了上句索取的信息。把省去的主语和系动词补回来，就是 His name is Bingley。',
  '「married or single」是 or 连接的两个并列表语，共用主语 he 和系动词 is。回答这种选择问句时，直接挑一个选项就可以。',
  '「single」承接丈夫给出的第二个选项，省去了 he is。句末的 to be sure 有“那当然”的口气，太太显然早已打听清楚了。',
  '「of large fortune」紧跟 man，说明这位单身汉家财丰厚。后半句连动词和货币单位都省了，a year 表示“每年”，补充说明他的年收入。',
  '「What a fine thing」用 What 加 a、形容词和单数名词构成感叹。主语和谓语可以省去，for our girls 点出太太认定会从中受益的人。',
  '「How so」里的 so 代指上句所说的“对女儿们是件好事”。这句简短的追问请对方把理由说清楚，相当于“怎么见得”。',
  '「how can it affect them」中，it 指有钱的单身汉搬来这件事，them 指女儿们。can 放在主语前构成疑问，后面直接接动词原形 affect。',
  '「replied his wife」是插入的叙述语，把它前后的引语连起来读即可。how can you be so 加形容词常用来责怪对方，太太在埋怨丈夫太会惹人烦。',
  '「his marrying one of them」整个作介词 of 的宾语。his 点出娶亲的人是那位单身汉，one of them 指女儿中的一个。句首的 must know 带有“你明明知道”的语气。',
  '「his design」指年轻人自己的打算，in settling here 说明这是谁做什么事时的打算。先生故意把太太的心愿说成了租客来此定居的目的。',
  '「Design」原样接过丈夫刚说的名词，用升调把这个词变成反问。太太惊讶的是丈夫竟以为对方已有娶亲的打算。',
  '「Nonsense」单独用作感叹，表示太太断然驳回了这个说法。talk so 里的 so 指“像刚才那样说话”，句尾用感叹号强化了 how can you 的责怪语气。',
  `先听判断｜「it is very likely」先说“很有可能”，后面的「that he may fall in love」才说出可能发生的事。宾利也许会爱上其中一个女儿。
再听要求｜「and therefore」把猜测变成了催促。丈夫「must visit him」，还得赶在「as soon as he comes」，也就是人一到就去。`,
  '「see no occasion for」表示看不出做某事的必要。that 指太太刚催促的拜访，occasion 在这里取“必要、缘由”的意思。',
  `先按分号断开｜前半句说谁去拜访，后半句解释为什么让女儿们自己去更好。
两种安排｜「You and the girls may go」是母女同去。破折号后「or you may send them by themselves」改成女儿们自己去。「which」指的就是后一种安排。
说出理由｜从「for」跳到逗号后的「Mr. Bingley might like you the best of the party」。让女儿们自己去，因为宾利可能最中意你。
>为什么会中意你｜中间的「as you are」读作“既然你……”，给宾利可能喜欢你这件事补上原因。
>>怎样比相貌｜「as handsome as any of them」要连着读。两个 as 把 handsome 夹在中间，意思是“和她们中的任何一个一样漂亮”。
合起来读｜“你这么漂亮，要是也去了，宾利看上的说不定是你。”班纳特先生拿妻子开了个玩笑。`,
  '「you flatter me」是对赞美的谦辞，直译是“你把我夸得太好了”。一般现在时的 flatter 指对方眼下正说的这番好话。',
  '「have had」中，前一个 have 是完成时助动词，had 表示“拥有”。my share of beauty 委婉地说自己也曾有几分姿色，but 和 now 把话题转到如今。',
  '「When a woman has five grown-up daughters」说的是女人到了某个人生阶段的情形。ought to 表示理应如此，give over 后接 thinking，表示该停止惦记这件事了。',
  '「has not often much beauty」用的是较旧的否定语序，换成现代说法可读作 doesn’t often have much beauty。to think of 修饰 beauty，先生拿妻子刚才的用词反过来打趣她。',
  '「go and see」合起来就是“前去拜访”，两个动词共用 must。indeed 加重催促的语气，when he comes 说明该在什么时候登门。',
  '「more than I engage for」意为超出了我愿意应承的范围。I assure you 听起来像在郑重保证，先生能保证的却恰恰是这件事他答应不了。',
  '「consider your daughters」以动词原形开头，省去听话人 you。太太用这个祈使句把丈夫的注意力从拜访之礼转到女儿们的前途上。',
  '「Only think」近似“你就想想看”，后面接 what 引出的感叹内容。it would be 保留陈述语序，would 表示设想其中一个女儿嫁给宾利后的生活。',
  '「merely on that account」表示单单为了这个缘故，指替女儿物色婚事。for 后面用平日的惯例解释这回登门有多特别，you know 是插入语。',
  '「it will be impossible for us to visit him」用 it 占据主语位置，实际说的是我们去拜访他这件事办不到。句末 if you do not 省去了 visit him，指丈夫若不先去拜访。',
  '「over scrupulous」里的 over 表示程度过头，太太把拜访的礼数看得太重。surely 放在句末，带有“你未免也太……了吧”的口气。',
  `先按分号断开｜「I dare say」是“我敢说”，他猜宾利会很高兴见到太太。接着「I will send a few lines by you」说自己打算托她捎封短信。
为什么写信｜「to assure him」是为了让宾利放心，信里要表明父亲「my hearty consent」，也就是衷心赞同这门婚事。
>他可以娶谁｜「his marrying」指宾利娶妻。「whichever he chooses of the girls」整个儿是娶的对象，女儿中随他挑哪一个都行。
话锋一转｜破折号后「though」补上一点保留。嘴上说随便挑，父亲还是要替莉齐美言几句。`,
  '「I desire you will」可以在 desire 后补上 that，后面的 you 是 will do 的主语。no such thing 指上一句中替莉齐说好话这件事，语气近乎命令。',
  `先听结论｜「not a bit better」是“一点儿也没比别人强”。冒号后是太太拿出来的两个例子。
比相貌｜「not half so handsome as Jane」是说莉齐连简的一半漂亮都没有。
再比脾气｜「nor」接着否定，省去了重复的主语和系动词。「half so good-humoured as Lydia」换成跟莉迪娅比好脾气。这两处说“一半”都是在夸张。`,
  '「are always giving」用进行时配 always，带出对反复发生的行为的不满。give 后的 her 指莉齐，the preference 是父亲给她的优待。',
  '「none of them」补充说明主语 They 中没有一个例外，意思接近 None of them have much to recommend them。后面的 but 又单挑出莉齐，quickness 在这里指头脑机灵。',
  '「how can you」在这里表示责问，太太觉得丈夫竟这样数落孩子，实在说不过去。own 强调这些孩子正是他自己的亲骨肉。',
  '「take delight in」表示以某事为乐，介词 in 后接动名词 vexing。me 是 vexing 的宾语，太太认定丈夫就爱惹她生气。',
  '「have no compassion on」表示对某人毫无怜惜。太太把 my poor nerves 当成值得人心疼的对象，也给了丈夫下文把“神经”当人说的机会。',
  '「mistake」在这里直接作动词，后接宾语 me，意为“误会了我”。先生用一句 my dear 称呼太太，语气依然亲热。',
  '「have a high respect for」表示对某个对象十分敬重。先生把通常用来谈人的说法用在太太的 nerves 上，顺势将它们拟人化。',
  '「They」接上句复数的 nerves，所以系动词用 are。my old friends 作表语，先生把太太常挂在嘴边的神经说成自己的老相识。',
  '「have heard you mention them」里，have heard 是现在完成时，hear 后接人和动词原形 mention。these twenty years at least 说的是至少二十年来，them 仍指太太的神经。',
  '「what I suffer」整体作 know 的宾语，表示“我所受的苦”。这是嵌在句子里的问句，所以主语 I 仍在动词 suffer 前面。',
  '「get over it」和 live to see 共用前面的 you will，都是先生口中希望太太能做到的事。see 后接 many young men 和动词原形 come，表示亲眼见他们搬来。',
  '「twenty such」省去了上文的 young men，意为二十个那样的年轻人。if 从句中的 should 表示假设，since 则交代缘由，丈夫就是不肯登门。',
  '「Depend upon it」是让对方放心的祈使说法，后面的 that 从句说明保证的内容。when there are twenty 指将来人数凑足之时，I will visit 才是先生许下的承诺。',
  `先抓因果｜从「Mr. Bennet was so odd a mixture」直接读到「that the experience」。班纳特先生的性情是如此古怪的组合，以至于连相处多年的太太都摸不透他。
古怪在哪儿｜「so odd a mixture」把“多么古怪”提到名词前面。后面依次列出聪敏、讥诮、矜持和反复无常。
看清结果｜把「the experience of three-and-twenty years」当成一个整体。二十三年的相处「had been insufficient」，还是不够。
>不够做什么｜「to make his wife understand」补足上文。make 后接人和动词原形，意思是让太太弄明白他的性格。`,
  '「less difficult to develope」是在拿太太的心思跟丈夫的性情作比较。develope 是 develop 的旧拼法，Her mind 指的正是人们要去弄明白的对象。',
  '「of mean understanding」中的 mean 表示程度低。这一个 of 还管着后面的 little information 和 uncertain temper，三项并列，依次说她的悟性、见识和脾气。',
  '「fancied herself nervous」里，herself 作宾语，形容词 nervous 补充说明她把自己想成什么样。前面的 When 从句说的是反复出现的情形，每回她一不如意就会这样想。',
  '「to get her daughters married」作表语，说明她一辈子的头等大事，get 后接宾语和表示结果的 married。冒号后 its 指 her life，visiting 和 news 列出她生活里的两样消遣。',
]

export const prideGrammar: ReadonlyMap<string, string> = new Map(
  prideTranslations.map(({ en }, index) => [en, notes[index]]),
)
