# Usage: python extract-schedule.py iggesund-12-tim-2027.pdf > schedule-extracted.json
# Requires PyMuPDF. Does not modify or reproduce the original PDF.
import fitz,datetime,calendar,json,sys
result={}
for page in fitz.open(sys.argv[1]):
    words=page.get_text('words')
    for m in range(6):
        off=135*m
        for d in range(1,calendar.monthrange(2027,page.number*6+m+1)[1]+1):
            date=datetime.date(2027,page.number*6+m+1,d)
            candidates=[w for w in words if w[4]==str(d) and abs((w[0]+w[2])/2-(40.4+off))<4 and w[1]>100]
            assert len(candidates)==1,(date,candidates)
            y=candidates[0][1];codes=''
            for i in range(6):
                x=70.4+off+15*i
                c=[w[4] for w in words if abs((w[0]+w[2])/2-x)<5 and abs(w[1]-y)<1.5 and w[4] in ['F','E','N','D','-']]
                assert len(c)<=1,(date,i,c)
                codes+=c[0] if c else '.'
            result[date.isoformat()]=codes
assert len(result)==365
print(json.dumps(result,indent=2))
