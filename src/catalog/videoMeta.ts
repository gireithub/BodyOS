export interface ExerciseVideoMeta {
  enName: string;
  videoQuery?: string;
  l4VideoQuery?: string;
}

/**
 * 全部内置动作的英文名与精准视频搜索词（用于 YouTube / 小红书 / B站 真人示范兜底）。
 */
export const EXERCISE_VIDEO_META: Record<string, ExerciseVideoMeta> = {
  // 一、主训力量（22）
  'decline-deficit-pushup': {
    enName: 'Decline Deficit Push-Up',
    videoQuery: '下斜深度俯卧撑 俯卧撑支架 标准动作',
    l4VideoQuery: '伪俄挺俯卧撑 Pseudo Planche Pushup 标准动作',
  },
  'archer-pushup': {
    enName: 'Archer Push-Up',
    videoQuery: '弓箭手俯卧撑 Archer Pushup 标准动作教学',
  },
  'kneeling-db-ohp': {
    enName: 'Tall Kneeling Dumbbell Overhead Press',
    videoQuery: '跪姿哑铃推举 标准动作教学',
    l4VideoQuery: '单臂跪姿哑铃推举 Single Arm Kneeling Press 标准动作',
  },
  'db-lateral-raise': {
    enName: 'Dumbbell Lateral Raise',
    videoQuery: '哑铃侧平举 标准动作 不耸肩',
  },
  'overhead-db-triceps': {
    enName: 'Overhead Dumbbell Triceps Extension',
    videoQuery: '过头哑铃臂屈伸 颈后臂屈伸 标准动作',
  },
  'weighted-pullup': {
    enName: 'Weighted Pull-Up',
    videoQuery: '负重正手引体向上 标准动作',
  },
  'one-arm-supported-row': {
    enName: 'Single-Arm Supported Dumbbell Row',
    videoQuery: '单臂哑铃支撑划船 标准动作 练背',
  },
  chinup: {
    enName: 'Narrow Grip Chin-Up',
    videoQuery: '反手窄距引体向上 Chin-up 标准动作',
  },
  'bent-over-rear-delt-fly': {
    enName: 'Bent-Over Dumbbell Rear Delt Fly',
    videoQuery: '俯身哑铃反向飞鸟 三角肌后束 标准动作',
  },
  'db-hammer-curl': {
    enName: 'Dumbbell Hammer Curl',
    videoQuery: '哑铃锤式弯举 标准动作',
  },
  'bulgarian-split-squat': {
    enName: 'Bulgarian Split Squat',
    videoQuery: '保加利亚分腿蹲 哑铃 标准动作教学',
    l4VideoQuery: '赤字保加利亚分腿蹲 Deficit Bulgarian Split Squat 标准动作',
  },
  'b-stance-rdl': {
    enName: 'B-Stance Dumbbell RDL',
    videoQuery: '错步哑铃硬拉 B-Stance RDL 标准动作教学',
    l4VideoQuery: '悬空单腿哑铃硬拉 Single Leg RDL 标准动作',
  },
  'heel-elevated-db-squat': {
    enName: 'Heel Elevated Dumbbell Squat',
    videoQuery: '垫高脚跟哑铃深蹲 标准动作',
  },
  'bird-dog': {
    enName: 'Bird Dog Exercise',
    videoQuery: '鸟狗式 四足跪立触碰 核心稳定 标准动作',
  },
  'dead-bug-cross-crunch': {
    enName: 'Controlled Cross Crunch Core',
    videoQuery: '护腰卷腹 死虫式 对侧卷腹 核心控制',
  },
  'bar-deficit-pushup': {
    enName: 'Deficit Push-Up on Pushup Bars',
    videoQuery: '支架深度俯卧撑 俯卧撑支架 标准动作',
    l4VideoQuery: '伪俄挺支架俯卧撑 Pseudo Planche Pushup 标准动作',
  },
  'floor-db-fly': {
    enName: 'Floor Dumbbell Chest Fly',
    videoQuery: '地板哑铃飞鸟 标准动作 护肩',
  },
  'pullup-bw': {
    enName: 'Strict Bodyweight Pull-Up',
    videoQuery: '正手引体向上 标准动作 沉肩',
    l4VideoQuery: '负重正手引体向上 Weighted Pullup 标准动作',
  },
  'db-reverse-lunge': {
    enName: 'Dumbbell Reverse Lunge',
    videoQuery: '哑铃后撤箭步蹲 标准动作 护膝',
    l4VideoQuery: '赤字后撤箭步蹲 Deficit Reverse Lunge 标准动作',
  },
  'db-single-leg-glute-bridge': {
    enName: 'Dumbbell Single-Leg Glute Bridge',
    videoQuery: '哑铃单腿臀桥 标准动作 夹臀不顶腰',
  },
  'db-bicep-curl': {
    enName: 'Strict Dumbbell Bicep Curl',
    videoQuery: '哑铃二头弯举 标准动作 不借力',
  },
  'floor-db-skullcrusher': {
    enName: 'Floor Dumbbell Skullcrusher',
    videoQuery: '地板仰卧哑铃臂屈伸 标准动作',
  },

  // 二、动态热身（17）
  'wu-open-book': {
    enName: 'Open Book Thoracic Rotation',
    videoQuery: '胸椎开合书本式 Open Book 热身标准动作',
  },
  'wu-wrist-scapula': {
    enName: 'Wrist Mobility and Scapular Push-Up',
    videoQuery: '腕关节热身 肩胛俯卧撑 前伸后缩 标准动作',
  },
  'wu-wall-slides-ext-rot': {
    enName: 'Wall Slides Shoulder External Rotation',
    videoQuery: '靠墙天使 Wall Slides 站姿肩外旋 热身',
  },
  'wu-pushup-control': {
    enName: 'Tempo Control Push-Up Warmup',
    videoQuery: '标准俯卧撑 慢放控制 热身',
  },
  'wu-kneeling-ohp-light': {
    enName: 'Light Kneeling Dumbbell Press Warmup',
    videoQuery: '跪姿哑铃推举 轻重量热身',
  },
  'wu-cat-cow-twist': {
    enName: 'Cat Cow Thoracic Spine Mobility',
    videoQuery: '猫牛式 胸椎旋转 穿针引线 热身',
  },
  'wu-deadhang-scap-pullup': {
    enName: 'Dead Hang and Scapular Pull-Up',
    videoQuery: '单杠死挂 肩胛下沉 引体热身 标准动作',
  },
  'wu-prone-wy': {
    enName: 'Bent Over W Y T Raises',
    videoQuery: '俯身 WY 激活 上背 肩胛热身',
  },
  'wu-easy-pullup': {
    enName: 'Controlled Bodyweight Pull-Up Warmup',
    videoQuery: '正手引体向上 热身 沉肩启动',
  },
  'wu-one-arm-row-light': {
    enName: 'Light Single Arm Dumbbell Row Warmup',
    videoQuery: '单臂哑铃支撑划船 热身 标准动作',
  },
  'wu-ankle-knee-to-wall': {
    enName: 'Knee to Wall Ankle Dorsiflexion',
    videoQuery: '靠墙膝触墙 踝关节背屈 热身标准动作',
  },
  'wu-ankle-shortfoot-raise': {
    enName: 'Short Foot Activation and Calf Raise',
    videoQuery: '短足激活 慢速提踵 脚踝热身',
  },
  'wu-hip-90-90': {
    enName: '90-90 Hip Internal External Rotation',
    videoQuery: '90-90 髋关节内外旋切换 热身标准动作',
  },
  'wu-worlds-greatest': {
    enName: "World's Greatest Stretch",
    videoQuery: '世界最伟大拉伸 Worlds Greatest Stretch 标准动作',
  },
  'wu-bw-bulgarian-hinge': {
    enName: 'Bodyweight Bulgarian Split Squat and Hip Hinge',
    videoQuery: '徒手保加利亚分腿蹲 髋铰链 热身',
  },
  'wu-single-glute-lunge': {
    enName: 'Single Leg Glute Bridge and Reverse Lunge Warmup',
    videoQuery: '单腿臀桥激活 徒手后撤箭步蹲 热身',
  },
  'wu-shoulder-circles': {
    enName: 'Shoulder Circles and External Rotation Warmup',
    videoQuery: '站姿绕肩 肩外旋 肩袖热身',
  },

  // 三、静态拉伸（14）
  'st-doorway-pec': {
    enName: 'Doorway Pec Stretch',
    videoQuery: '门框胸大肌 胸小肌拉伸 标准动作',
  },
  'st-overhead-triceps': {
    enName: 'Overhead Triceps Stretch',
    videoQuery: '过头肱三头肌拉伸 标准动作',
  },
  'st-cross-body-rear-delt': {
    enName: 'Cross Body Posterior Shoulder Stretch',
    videoQuery: '交叉臂三角肌后束拉伸 标准动作',
  },
  'st-child-pose': {
    enName: "Child's Pose Thoracic Stretch",
    videoQuery: '婴儿式放松 胸椎背阔肌拉伸 标准动作',
  },
  'st-lat-hang-door': {
    enName: 'Single Arm Doorway Lat Stretch',
    videoQuery: '单手抓门框 背阔肌拉伸 标准动作',
  },
  'st-wall-bicep-forearm': {
    enName: 'Wall Bicep and Forearm Stretch',
    videoQuery: '扶墙肱二头肌 前臂屈肌拉伸 标准动作',
  },
  'st-upper-back-hug': {
    enName: 'Seated Upper Back Rhomboid Stretch',
    videoQuery: '上背 菱形肌 抱膝团身拉伸',
  },
  'st-neck-upper-trap': {
    enName: 'Upper Trapezius Neck Side Stretch',
    videoQuery: '颈侧 上斜方肌放松拉伸 标准动作',
  },
  'st-quad-hip-flexor': {
    enName: 'Half Kneeling Quad and Hip Flexor Stretch',
    videoQuery: '半跪姿股四头肌 髂腰肌拉伸 标准动作',
  },
  'st-figure-4-glute': {
    enName: 'Supine Figure 4 Glute Piriformis Stretch',
    videoQuery: '仰卧4字梨状肌 臀肌拉伸 标准动作',
  },
  'st-gentle-hamstring': {
    enName: 'Supine Gentle Hamstring Stretch',
    videoQuery: '仰卧温和腘绳肌 大腿后侧拉伸',
  },
  'st-calf-gastroc-soleus': {
    enName: 'Wall Gastrocnemius and Soleus Calf Stretch',
    videoQuery: '靠墙直膝屈膝小腿拉伸 腓肠肌 比目鱼肌',
  },
  'st-plantar-release': {
    enName: 'Plantar Fascia Release Massage',
    videoQuery: '足底筋膜放松 网球滚动 标准动作',
  },
  'st-quick-arms': {
    enName: 'Quick Triceps and Biceps Stretch',
    videoQuery: '过头三头 扶墙二头 手臂拉伸放松',
  },

  // 四、康复与急救（22）
  'rehab-short-foot': {
    enName: 'Short Foot Exercise',
    videoQuery: '短足训练 Short Foot 脚踝康复 足弓激活',
  },
  'rehab-ankle-circles': {
    enName: 'Ankle Alphabet Mobility Circles',
    videoQuery: '脚踝字母表 踝关节慢速画圈 康复训练',
  },
  'rehab-wall-eversion': {
    enName: 'Isometric Ankle Eversion Against Wall',
    videoQuery: '脚踝等长外翻 墙角抗阻外翻 腓骨肌康复',
  },
  'rehab-band-eversion': {
    enName: 'Resistance Band Ankle Eversion',
    videoQuery: '弹力带脚踝抗阻外翻 腓骨肌训练 标准动作',
  },
  'rehab-band-inversion': {
    enName: 'Resistance Band Ankle Inversion',
    videoQuery: '弹力带脚踝抗阻内翻 胫骨后肌训练 标准动作',
  },
  'rehab-slow-calf-raise': {
    enName: 'Slow Eccentric Calf Raise Straight and Bent Knee',
    videoQuery: '慢速提踵 直膝微屈膝 脚踝跟腱康复',
  },
  'rehab-sls-eyes-open': {
    enName: 'Single Leg Balance Eyes Open Ankle Rehab',
    videoQuery: '单脚站立 脚踝本体感觉 平衡康复',
  },
  'rehab-toe-piano': {
    enName: 'Toe Yoga Short Foot Exercise',
    videoQuery: '脚趾钢琴 Toe Yoga 足底固有肌训练',
  },
  'rehab-eccentric-step-raise': {
    enName: 'Eccentric Heel Drop on Step Alfredson',
    videoQuery: '台阶单脚离心提踵 跟腱 比目鱼肌离心康复',
  },
  'rehab-sebt-reach': {
    enName: 'Star Excursion Balance Test Reach Exercise',
    videoQuery: '星形伸展平衡 SEBT 单脚触地 脚踝动态稳定',
  },
  'rehab-sls-headturn-closed': {
    enName: 'Single Leg Balance Eyes Closed Head Turns',
    videoQuery: '闭眼单脚站立 转头单脚平衡 脚踝本体感觉',
  },
  'rehab-heel-toe-walk': {
    enName: 'Heel Walk and Toe Walk Ankle Rehab',
    videoQuery: '脚跟走 脚尖走 胫骨前肌 脚踝耐力康复',
  },
  'rehab-towel-sls': {
    enName: 'Single Leg Balance on Folded Towel',
    videoQuery: '不稳定平面单脚站立 毛巾单脚平衡 脚踝防扭伤',
  },
  'rehab-weighted-bent-raise': {
    enName: 'Weighted Single Leg Bent Knee Calf Raise',
    videoQuery: '单脚微屈膝负重提踵 比目鱼肌耐力训练',
  },
  'rehab-hop-and-stick': {
    enName: 'Single Leg Hop and Stick Landing Stability',
    videoQuery: '单脚跳落地稳停 Hop and Stick 脚踝动态防扭伤',
  },
  'rehab-sock-calf-raise': {
    enName: 'Calf Raise Squeezing Ball Between Ankles',
    videoQuery: '夹球提踵 夹袜提踵 纠正提踵外翻 胫骨后肌',
  },
  'acute-mckenzie-extension': {
    enName: 'Standing McKenzie Back Extension',
    videoQuery: '站立麦肯基伸展 扶腰后仰 护腰减压',
  },
  'acute-hip-flexor-stretch': {
    enName: 'Standing Lunge Hip Flexor Stretch',
    videoQuery: '站姿弓步髂腰肌拉伸 久坐开车护腰 不用跪地',
  },
  'acute-standing-cat-cow': {
    enName: 'Standing Cat Cow Hands on Knees',
    videoQuery: '站姿猫牛式 扶膝猫牛 脊柱灵活 护腰放松',
  },
  'acute-standing-figure-4': {
    enName: 'Standing Supported Figure 4 Glute Stretch',
    videoQuery: '站姿4字拉伸 扶墙梨状肌拉伸 久坐臀肌放松',
  },
  'acute-supported-traction-breathing': {
    enName: 'Standing Supported Spine Traction Decompression Breathing',
    videoQuery: '扶桌脊柱牵引拉伸 站姿婴儿式 4-6减压呼吸 护腰',
  },
  'acute-cat-cow': {
    enName: 'Cat Cow Spine Mobility Exercise',
    videoQuery: '猫牛式脊柱活动 护腰放松 标准动作',
  },
  'acute-90-90-breathing': {
    enName: '90-90 Supine Decompression Breathing',
    videoQuery: '仰卧90-90减压呼吸 护腰放松 沉肋骨',
  },
  'core-side-plank': {
    enName: 'Side Plank Core Stability',
    videoQuery: '侧桥 Side Plank 核心稳定 护腰标准动作',
  },
  'core-glute-bridge': {
    enName: 'Glute Bridge Peak Hold',
    videoQuery: '臀桥 夹臀停顿 久坐激活臀大肌 标准动作',
  },
};
