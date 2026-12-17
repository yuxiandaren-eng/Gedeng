"""Conservative checks shared by the built-in translators.

The 4B model supplies a contextual gloss. Specific grammar and colloquial
contractions below are authored rules. They are not claimed as model output.
"""
import re,unicodedata

def compact(jp):
    return re.sub(r'\s+','',unicodedata.normalize('NFKC',jp)).rstrip('?!。、…~♪')

# The returned highlight must be present in the line. Narrow patterns avoid
# guessing the conjugation from the last kana of an unrelated word.
RULES=[
    (r'なくて(?:も)?(?:いい|良い)(?:んだ|んです)?(?:よ|ね)?$', '否定的「ない」变成「なくて」，后接「いい」。是在告诉对方不用做某件事，语气比禁止柔和。'),
    (r'待ってて(?:ね|よ|くれ|ください)?$', '「待っていて」省去两个「て」之间的「い」，说成「待ってて」。意思是请对方先等一等。'),
    (r'(?:覚え|見|聞い|持っ|笑っ|歌っ|起き|信じ|そばにい)てて(?:ね|よ|くれ)?$', '末尾的「てて」把「ていて」中间的「い」省掉了，常用来请对方保持这个状态。'),
    (r'(?:来|行っ|会っ|知っ|決め|戻っ|言っ|見|食べ|聞い|帰っ|終わっ|忘れ)てない', '「ていない」在口语里略去「い」，读成「てない」。前面有「まだ」时，常译成“还没……”。'),
    (r'(?:会い|逢い|言い|知り|聞き|見|歌い|帰り|行き|伝え|触れ|笑い|泣き|抱きしめ)たくて', '表示愿望的「たい」变成「たくて」连接后文。后面接感受或结果时，可理解为“因为很想……”。'),
    (r'(?:ご飯|ごはん|飯)(?:を)?(?:食べ|食っ)て(?:い)?る(?:か|の|かな)?$', '「ご飯」可以泛指一顿饭。问对方近况时，「ちゃんと」有“有没有好好……”的关心语气。'),
    (r'(?:ましょう)(?:ね)?$', '动词后面的「ましょう」经常用来礼貌地提议，可译成“我们……吧”。'),
    (r'(?:し|見|聞き|会い|帰り|行き|歌い|食べ|話し|伝え)たいんだ(?:よ|ね)?$', '「たい」表示想做某事，「んだ」用来说明自己的心意，合在一起像是在向对方坦白。'),
    (r'なきゃ(?:いけない|ならない|ね|な)?$', '「なきゃ」来自「なければ」。口语里经常省掉后面的「いけない」，表示“得……了”。'),
    (r'(?:ちゃった|じゃった)(?:よ|ね|んだ)?$', '动词后面的「ちゃった／じゃった」来自「てしまった／でしまった」，可能带有遗憾，也可以只表示做完了。'),
    (r'っちまった', '「ってしまった」在比较随意的口语里可缩成「っちまった」，常带有事情已发生、难以挽回的语气。'),
    (r'(?:待っ|思っ|知っ|言っ|見|聞い|食べ|信じ|愛し|笑っ|泣い|生き|続い|握っ|歌っ|寝|探し|覚え|走っ|立っ|持っ)てる(?:よ|ね|の|んだ|んだよ|けど|から)?$', '口语常把「ている」缩成「てる」。它可以讲正在进行的动作，也可以讲延续至今的状态。'),
    (r'(?:飛ん|呼ん|読ん|遊ん|飲ん|住ん|選ん)でる(?:よ|ね|の|んだ|んだよ|けど|から)?$', '这里的「でる」来自「でいる」。唱得快时，「い」被省略，动作或状态仍在持续。'),
    (r'(?:見|待っ|食べ|思っ|知っ|泣い|笑っ|言っ|寝|逃げ|抱きしめ|歌っ)てた(?:よ|の|ね|んだ|けど)?$', '「ていた」口语里常缩成「てた」，说的是过去一段时间正在做的动作或当时的状态。'),
    (r'(?:歩こう|帰ろう|行こう|笑おう|歌おう|会おう|待とう|話そう|数えよう|食べよう|見よう)(?:よ|ね|か)?$', '这里用了意志形。和「一緒に」等词搭配时常在邀请对方，独白时也可以是在给自己打气。'),
    (r'(?:行か|離れ|離さ|泣か|忘れ|言わ|置いていか|消え|あきらめ|諦め|見|止め|やめ|逃げ)ないで(?:ね|よ|ください|くれ)?$', '动词否定形加「で」放在句尾，常是在请求对方“请别……”。'),
    (r'(?:て|で)(?:ほしかった|欲しかった)', '「ほしい」变成过去式「ほしかった」，回头说当时希望发生什么。愿望是否实现要看上下文。'),
    (r'(?:し|い|なっ|見|行っ|待っ|歩い|会っ|聞い|話し|言っ)ても(?:いい|良い)(?:かな|の|か|ですか)?$', '「てもいい」表示可以做某事。句尾上扬时常在问对方能不能这样做。'),
    (r'かもしれない|かもしれません|かもね$', '表示说话人觉得有这种可能，但没有把握。可以译成“也许”或“说不定”。'),
    (r'もう一度|もう一回', '这里的「もう」和次数一起用，表示在原来的基础上再来一次。'),
    (r'(?:気|き)がする', '把自己的感觉说得留有余地，表示“我总觉得……”或“好像……”。'),
    (r'(?:わかんない|分かんない|わかんねえ|わかんねぇ)', '「わからない」的口语说法，意思是“不知道”或“不明白”。'),
    (r'(?:だけど|けれども|けれど|んだけど)$', '用来转折或留下没说完的话。可以把后一句接过来一起理解。'),
    (r'今でも|いまでも', '「今」加「でも」，强调以前开始的心情或状态直到现在还在持续。'),
    (r'今のうちに|いまのうちに', '表示趁现在还有机会就赶紧做，暗示过一会儿可能就来不及。'),
    (r'あの日から|あの時から', '「から」标明时间的起点，后文常接从那时起一直持续的事情。'),
]
RULES=[(re.compile(p),detail) for p,detail in RULES]

def form(source):
    text=compact(source)
    for pattern,detail in RULES:
        match=pattern.search(text)
        if match:
            return [match.group(),detail,'']
    return None

def plain(zh,source):
    if not zh:return ''
    src=compact(source)
    # A meal on its own carries no information about the time of day.
    if re.search(r'ご飯|ごはん|飯',src) and not re.search(r'朝|夕|夜|晩|昼|今晩|ディナー|ランチ|モーニング',src):
        zh=re.sub(r'(?:晚|早|午|中)(?:饭|餐)','饭',zh)
        q=re.fullmatch(r'(?:(?:君|きみ|あなた|お前)[は、]?)?ちゃんと(?:ご飯|ごはん|飯)(?:を)?(?:食べ|食っ)て(?:い)?る(?:か|の|かな)?',src)
        if q and (source.rstrip().endswith(('?','？')) or src.endswith(('か','かな'))):
            return '你有没有好好吃饭？'
    if re.search(r'(?:待っ|笑っ|聞い|覚え|持っ)てて(?:ね|よ)?$',src):
        zh=zh.replace('正在等待着','等着')
        if '待ってて' in src:zh=zh.replace('再待一会','再等一会').replace('再待一下','再等一下')
    if 'まだ' in src and 'てない' in src and zh.startswith('没'):zh='还'+zh
    if src.endswith('から') and re.search(r'て(?:い)?ないから$',src) and not re.search(r'^(?:因为|由于)|[啊嘛呀呢][。！]?$' ,zh):
        zh='因为'+zh
    if source.rstrip().endswith(('？','?')) and not zh.endswith(('？','?')):
        zh=zh.rstrip('。！.')+'？'
    return zh.strip()

def check_gloss(source,zh,fragment,meaning):
    grounded=form(source)
    if grounded:return grounded,'本机句型规则'
    exclude=r'(?:敬语|谦语|连用形|连体形|仮定形|未然形|五段|一段动词|进行时态|省略了|的缩写|过去式|词性|动词原形|形容词|名词|缩略形|否定形式|口语化形式|助词|助动词|同第.句|与第.句)'
    if fragment and compact(fragment) in compact(source) and meaning and not re.search(exclude,meaning):
        if compact(meaning) not in (compact(zh),compact(fragment),compact(source)) and len(meaning)<65:
            return [fragment,meaning,''],''
    return ['','',''],''
