# Persistence: is Over Expectations a skill (repeatable) or noise? Split-half within season and year-over-year.
import polars as pl, numpy as np
import os
pl.Config.set_tbl_rows(80); pl.Config.set_tbl_width_chars(220)
D=os.environ.get("XFP_DATA","./xfp_data/")
P=pl.read_parquet(D+"panel.parquet").filter(pl.col("season")>=2009).unique(subset=["season","week","gsis"],keep="first")
P=P.with_columns((pl.col("act_base26")-pl.col("xfp_base26")).alias("oe"),
  ((pl.col("td")-pl.col("td_exp"))*6).alias("oe_td"),
  (pl.col("act_base26")-pl.col("xfp_base26")-(pl.col("td")-pl.col("td_exp"))*6).alias("oe_nontd"))
def sh(df,col,minh=4):
    h=df.with_columns((pl.col("week")%2).alias("h")).group_by("season","gsis","pos","h").agg(pl.len().alias("g"),pl.col(col).mean().alias("v"))
    w=h.pivot(on="h",index=["season","gsis","pos"],values=["v","g"]).drop_nulls().filter((pl.col("g_0")>=minh)&(pl.col("g_1")>=minh))
    return w
out=[]
for col,label in (("oe","Over Expectations/g (matched pieces)"),("oe_td","  TD part of OE"),("oe_nontd","  non-TD part (catches, yards, 1st downs)"),("xfp_base26","xFP/g"),("act_base26","actual/g (same pieces)")):
    for pos in ("QB","RB","WR","TE"):
        w=sh(P.filter(pl.col("pos")==pos),col)
        r=np.corrcoef(w["v_0"],w["v_1"])[0,1]; full=2*r/(1+r)
        # YoY
        s=P.filter(pl.col("pos")==pos).group_by("season","gsis").agg(pl.len().alias("g"),pl.col(col).mean().alias("v")).filter(pl.col("g")>=8)
        y=s.join(s.with_columns((pl.col("season")-1).alias("season")),on=["season","gsis"],suffix="_n")
        out.append(dict(metric=label,pos=pos,n_splithalf=w.height,r_half=round(r,3),r_fullseason=round(full,3),n_yoy=y.height,r_yoy=round(np.corrcoef(y["v"],y["v_n"])[0,1],3)))
print(pl.DataFrame(out))
